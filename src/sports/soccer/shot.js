// A shot: the chance it goes in, with every part of it named, and what happens when it does not. Open play, a
// corner, a free kick and a penalty all end here, so "Why that shot?" reads the same everywhere.
import { random } from '../../engine.js';
import { RULES } from './rules.js';
import { LANES, laneOf, zoneAt, mirror } from './grid.js';
import { xg, shotGeometry, XG } from './xg.js';
import { factors, buildChance } from './chance.js';
import { levels } from './players.js';
import { edge } from './sectors.js';
import { WEIGHTS, pickSomeone, playerAt, keeperOf, point } from './cast.js';
import { credit, creditTeam } from './stats.js';
import { FLAIR, shotMove, penaltyMove, flairLine } from './flair.js';

/* The numbers of a shot. `par`: the points an average shooter is behind the keeper he faces (shots come from
   midfielders and defenders as well as strikers, and the base chance already counts that), so that is the gap at
   which the finishing factor is nothing. (Measured over 400 matches of generated squads: the average shooter is 7
   behind at a rating of 60, 11 at 70 and 14 at 80, because a squad's untrained attributes do not grow with its
   rating (opponent.js): so the average shot shows −0.1, −0.5 and −1.2 points here, and better squads score a
   little less, 1.5 goals a team at 45 and 1.2 at 95.) `perPoint`: the share of the base chance a point of the shooter's edge
   over the keeper beyond it is worth (chance.js bends big gaps). `pressure`: the share a whole edge of the lane's attack over its defence
   adds. `counter`: the share added when the ball was just won high. `direct`: a free kick struck at goal is taken
   at leisure, so it is worth this many times an open shot from the same place (one swung into the area is not: the
   header or shot from it is worth what one from a corner is). Of the shots that do not go in, `save` are
   saved, `block` blocked (a header is rarely blocked: `headerBlock`) and the rest miss; a save or a block goes
   behind for a corner that often. `far` (metres) is where the words call it a shot from distance. */
export const SHOT = {
  par: 6,
  perPoint: 0.0065,
  pressure: 0.24,
  counter: 0.12,
  direct: 1.7,
  save: 0.33,
  block: 0.24,
  headerBlock: 0.06,
  saveCorner: 0.4,
  blockCorner: 0.4,
  far: 20,
  rebound: 22, // how far back out a shot blocked in open play drops, loose (pitch units)
  penaltySave: 0.6,
};
/* Across the pitch a post stands (goal / width) × 50 = 5.4 units from the middle of the goal. A goal or a save ends
   within `GOAL_Y` of the middle, well between the posts; a miss at least `WIDE[0]` from it (a unit and a half
   outside a post) and at most `WIDE[1]`. */
const GOAL_Y = 3.2,
  POST = (RULES.pitch.goal / RULES.pitch.width) * 50,
  WIDE = [POST + 1.5, 14.2];
const ids = (...players) => players.filter(Boolean).map(p => p.id);
const spread = (m, lo, hi) => (random(m) < 0.5 ? -1 : 1) * (lo + random(m) * (hi - lo));

/* The chance of a shot from open play or a set piece. */
function chanceOf(c, a, shooter, keeper, header) {
  const { att, def } = c,
    base = xg(a.spot.x, a.spot.y, header) * (a.direct ? SHOT.direct : 1),
    lane = LANES.indexOf(laneOf(a.spot.y)),
    role = att.shape[a.holder].role,
    f = factors(),
    behind = a.via === 'through' || a.via === 'long';
  f.duel(
    'finishing',
    base * SHOT.perPoint,
    levels(shooter, role, header ? 'header' : 'shot'),
    keeper ? levels(keeper, 'GK', 'save').map(level => level - SHOT.par) : [0, 0, 0, 0],
  );
  if (!a.direct)
    f.add('pressure', base * SHOT.pressure * edge(att.sectors.att[lane], def.sectors.def[2 - lane]));
  if (a.from === 'open' || a.from === 'counter')
    f.add(
      'tactics',
      base *
        (def.fx.pressing.shot +
          (behind ? def.fx.line.behind : def.fx.line.shot) +
          (a.from === 'counter' ? SHOT.counter : 0)),
    );
  // a signature finish the shooter has learned (flair.js): a share of the base chance
  const move = shotMove(att, shooter, { ...a, header });
  if (move) f.add('flair', Math.min(base * move.share, FLAIR.most));
  return Object.assign(f.chance(base), move && { move: move.key });
}
/** The role a kick from the mark is taken in: the slot the player stands in, except in goal (and off the pitch):
    a keeper is no worse from the mark for being the keeper, nor an outfield player who stands in for one. */
export const kickRole = (shape, slot, player) => (slot > 0 ? shape[slot].role : player.pos);
/* A kick from the mark. Penalties go in about three times in four at every level of the game, whoever takes them:
   so the chance is the base (xg.js XG.penalty) moved by `perPoint` for every point the kicker (finishing and
   composure) is over or under the keeper he faces (his saving), in a straight line and no more than `most`
   points either way, and held between `lo` and `hi`. Tired legs count for `tired` of what they do to a rating (a
   kick is one stride, not a run), and so does a place in the team that is not the kicker's own (`fit`). Without
   these the open-play curve for a mismatch made a tired midfielder's kick against a fresh keeper worth 20%, and
   the better team won 43 shootouts of 46 over the seasons measured. Now, over 150 shootouts on tired legs each:
   level teams score 73% and the better of two twenty points apart wins 67% (76% of its kicks for 67%). */
export const SPOT = { perPoint: 0.0025, most: 40, lo: 0.55, hi: 0.88, tired: 0.25, fit: 0.25 };
function penaltyChance(c, slot, shooter, keeper) {
  const mine = levels(shooter, kickRole(c.att.shape, slot, shooter), 'penalty'),
    theirs = keeper ? levels(keeper, 'GK', 'save') : mine.map(level => level - SPOT.most),
    gap = level => Math.max(-SPOT.most, Math.min(SPOT.most, mine[level] - theirs[level])) * SPOT.perPoint;
  return buildChance(
    XG.penalty,
    [
      ['finishing', gap(0)],
      ['fit', (gap(1) - gap(0)) * SPOT.fit],
      ['fatigue', (gap(2) - gap(1)) * SPOT.tired],
      ['morale', gap(3) - gap(2)],
      ['flair', penaltyMove(c.att, shooter)], // a learned Panenka (flair.js): nothing without it
    ],
    SPOT.lo,
    SPOT.hi,
  );
}

/** The chance a kick from the mark by `shooter` (in slot `slot`) goes in against the keeper, before it is taken. */
export const kickChance = (c, slot, shooter) => penaltyChance(c, slot, shooter, keeperOf(c.def)).p;

/** A kick from the penalty mark by `shooter` (in slot `slot`, or off the bench in a shootout) against the keeper:
    the chance, rolled. Returns { chance, how: 'goal' | 'save' | 'miss' }. */
export function spotKick(m, c, slot, shooter) {
  const chance = penaltyChance(c, slot, shooter, keeperOf(c.def));
  chance.made = random(m) < chance.p;
  return { chance, how: chance.made ? 'goal' : random(m) < SHOT.penaltySave ? 'save' : 'miss' };
}
/** Where a kick at goal from (x, y) ends, as a path point. */
export function finish(m, how, x, y, t) {
  if (how === 'goal') return point(100, 50 + spread(m, 0, GOAL_Y), t, 'goal');
  if (how === 'save') return point(99, 50 + spread(m, 0, GOAL_Y), t, 'save');
  if (how === 'block') return point(x + (100 - x) * 0.3, y + (50 - y) * 0.3, t, 'block');
  return point(100, 50 + spread(m, WIDE[0], WIDE[1]), t, 'miss');
}

function stemOf(a, how, header, distance, corner, maker) {
  const struck = a.from === 'penalty' || a.direct; // a free kick swung in is worded as the shot it became
  if (how === 'goal') {
    if (struck) return `goal.${a.from}`;
    if (header) return 'goal.header';
    if (a.from === 'counter') return 'goal.counter';
    if (distance > SHOT.far) return 'goal.far';
    // set up by a team-mate's pass, or his own work: he carried it there, or won it himself
    return maker && a.via !== 'carry' ? 'goal.assist' : 'goal.shot';
  }
  // a header has its own lines: "shoots", "his shot" are a foot's
  if (how === 'save' && a.from === 'penalty') return 'save.penalty';
  if (how === 'save')
    return header ? (corner ? 'save.cornerHead' : 'save.head') : corner ? 'save.corner' : 'save.hold';
  if (how === 'block')
    return header ? (corner ? 'block.cornerHead' : 'block.head') : corner ? 'block.corner' : 'block.loose';
  if (struck) return `miss.${a.from}`;
  return header ? 'miss.header' : distance > SHOT.far ? 'miss.far' : 'miss.shot';
}

/**
 * The player in slot `a.holder` shoots from `a.spot`. `a.from` is 'open', 'counter', 'corner', 'freekick' or
 * 'penalty'; `a.direct` a free kick struck at goal; `a.header` a header; `a.prev` the slot of the player who set it
 * up (-1: nobody). Returns the outcome.
 */
export function shoot(m, c, a) {
  const { att, def } = c,
    shooter = playerAt(att, a.holder),
    keeper = keeperOf(def),
    maker = a.prev >= 0 && a.prev !== a.holder ? playerAt(att, a.prev) : null,
    header = !!a.header,
    penalty = a.from === 'penalty',
    { distance } = shotGeometry(a.spot.x, a.spot.y);
  let chance, how;
  let move = null; // the signature move a goal was scored with (flair.js)
  if (penalty) {
    ({ chance, how } = spotKick(m, c, a.holder, shooter));
    if (penaltyMove(att, shooter)) move = 'panenka';
  } else {
    chance = chanceOf(c, a, shooter, keeper, header);
    move = chance.move ?? null;
    delete chance.move;
    chance.made = random(m) < chance.p;
    const roll = random(m),
      block = header ? SHOT.headerBlock : SHOT.block;
    how = chance.made ? 'goal' : roll < SHOT.save ? 'save' : roll < SHOT.save + block ? 'block' : 'miss';
  }
  // a save or a block can go behind for a corner (a saved penalty is held or cleared: the words say no more)
  const corner =
      !penalty &&
      ((how === 'save' && random(m) < SHOT.saveCorner) || (how === 'block' && random(m) < SHOT.blockCorner)),
    blocker =
      how === 'block' ? playerAt(def, pickSomeone(m, def, a.spot.x, a.spot.y, WEIGHTS.defend, true)) : null,
    onTarget = how === 'goal' || how === 'save',
    t = a.t + 0.5 + distance / 28;
  a.path.at(-1).a = 'shot';
  a.path.push(finish(m, how, a.spot.x, a.spot.y, t));
  // a shot blocked in open play comes back off the defender: loose, out past where it was struck
  if (how === 'block' && !corner)
    a.path.push(
      point(
        Math.max(0, a.spot.x - SHOT.rebound),
        Math.min(100, Math.max(0, a.spot.y + (a.spot.y < 50 ? 10 : -10))),
        t + 1.2,
        'loose',
      ),
    );
  const end = a.path.at(-1);
  creditTeam(m, att.side, { shots: 1, onTarget: onTarget ? 1 : 0, xg: chance.base, corners: corner ? 1 : 0 });
  credit(m, att.side, shooter, { shots: 1, onTarget: onTarget ? 1 : 0, xg: chance.base });
  if (how === 'goal') {
    credit(m, att.side, shooter, { goals: 1 });
    if (maker) credit(m, att.side, maker, { assists: 1 });
    if (keeper) credit(m, def.side, keeper, { conceded: 1 });
  } else if (maker) credit(m, att.side, maker, { keyPasses: 1 });
  if (how === 'save' && keeper) {
    credit(m, def.side, keeper, { saves: 1 });
    creditTeam(m, def.side, { saves: 1 });
  }
  if (blocker) credit(m, def.side, blocker, { blocks: 1 });
  const stopper = how === 'save' ? keeper : blocker;
  return {
    ...(move && how === 'goal' && { flair: flairLine(move, shooter) }),
    kind: how,
    side: att.side,
    from: a.from,
    header,
    stem: stemOf(a, how, header, distance, corner, maker),
    params: {
      name: shooter.name,
      ...(maker && { from: maker.name }),
      ...(keeper && { keeper: keeper.name }),
      ...(blocker && { def: blocker.name }),
    },
    players: ids(shooter, how === 'goal' ? maker : stopper, how === 'goal' ? null : maker),
    path: a.path,
    chance,
    xg: chance.base,
    zone: a.zone,
    threat: a.gained ?? 0,
    peak: Math.max(a.peak ?? 0, chance.p),
    lane: a.lane ?? laneOf(a.spot.y),
    distance: Math.round(distance * 10) / 10,
    goal: how === 'goal',
    dead: how === 'goal' || how === 'miss' || corner,
    stop: how === 'goal' ? 'goal' : corner ? 'corner' : how === 'miss' ? 'goalKick' : undefined,
    next:
      how === 'goal'
        ? { side: def.side, kind: 'restart', put: 'kickOff', zone: 5 * 8 + 4 }
        : corner
          ? { side: att.side, kind: 'corner' }
          : how === 'miss'
            ? { side: def.side, kind: 'restart', put: 'goalKick', zone: 1 * 8 + 4 }
            : how === 'save'
              ? { side: def.side, kind: 'restart', zone: mirror(zoneAt(end.x, end.y)) } // the keeper holds it
              : { kind: 'loose', by: att.side, zone: zoneAt(end.x, end.y) }, // off a defender: anybody's
  };
}
