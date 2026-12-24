// One football play, read for the drawing: how the ball travels between the points of its path, when the play is
// decided, who the key players are and where each stands at a given second, and the few words shown when it resolves.
// No DOM (tests/field2d.test.js). Positions are in the event's own yards (from the acting side's goal line); football.js
// turns them to the field with geometry.js toFieldX.
//
// The path actions this understands (docs/multisport/field2d.md lists them for the engine's adapter); any other action
// is a carry along the ground:
//   snap, handoff, scramble   the ball is carried from here
//   throw                     it leaves the passer's hand and flies to the next point
//   catch                     caught: carried from here
//   incomplete                it hits the ground: the play is decided
//   intercept, recover        the defence takes it and carries it back
//   kick, punt                it is kicked from here and flies, higher than a pass
//   field                     the receiving side catches the kick and returns it
//   touchback, faircatch      the kick is dead here: decided
//   kept                      the kicking side recovers its own kick and keeps the ball (driveChart.js)
//   good, miss                a kick at the posts: decided
//   tackle, sack, oob, down   the ball carrier is stopped: decided
//   score, safety             the goal line: decided
//   flag                      a penalty is marked here
//   spot                      where the ball is put for the next snap: it is set down, not carried there
import { FOOTBALL_FIELD, clamp, otherSide } from './geometry.js';
import { ballAt, cleanPath, decidedAt, firstPoint } from './path.js';
import { TRY_KINDS } from './driveChart.js';

export const DECIDING = new Set([
  'tackle',
  'sack',
  'oob',
  'down',
  'score',
  'safety',
  'incomplete',
  'good',
  'miss',
  'touchback',
  'faircatch',
]);
const STOPPED = ['tackle', 'sack', 'oob', 'down', 'score', 'safety'];
const GROUND = Object.freeze({ mode: 'ground', peak: 0 });
const JUMP = Object.freeze({ mode: 'jump', peak: 0 });
// How high the ball goes, as a share of how far it flies, within limits (yards): a pass, a kick, a punt.
const LOFT = Object.freeze({
  throw: { share: 0.14, min: 1.2, max: 7 },
  kick: { share: 0.26, min: 5, max: 15 },
  punt: { share: 0.34, min: 7, max: 18 },
});
const MID = FOOTBALL_FIELD.width / 2;
const SIDELINE_ROOM = 3; // yards a player keeps from the sideline
const RECEIVER_SPLIT = 5; // how much wider than his catch a receiver lines up
const PURSUIT = { x: 7, y: 4 }; // where a tackler comes from, relative to the tackle
const RUSH = { x: 1.5, y: 5 }; // where a pass rusher starts, relative to the line and the sack
const COVERAGE = { x: 12, y: 6 }; // where the kicking side's tackler starts, relative to the kick
const BESIDE = 1; // a tackler ends this close to the ball, along and across the field

/** How the ball gets from one path point to the next (path.js `travel`). */
export function travel(from, to, dist) {
  if (to.a === 'spot') return JUMP;
  const loft = LOFT[from.a];
  return loft ? { mode: 'air', peak: clamp(dist * loft.share, loft.min, loft.max) } : GROUND;
}

/** Seconds into the path at which the play's outcome is decided (see DECIDING); the end of the path with none. */
export const decided = event => decidedAt(cleanPath(event.path), DECIDING);

// What kind of play the path draws, whatever the event calls it (a 'td' can be a run, a pass or a return).
function shapeOf(event, path) {
  if (TRY_KINDS.includes(event.kind) && event.kind !== 'pat')
    return firstPoint(path, ['throw']) ? 'pass' : 'run';
  if (firstPoint(path, ['kick', 'punt'])) return 'kick';
  if (firstPoint(path, ['throw'])) return 'pass';
  return 'run';
}
const ROLES = Object.freeze({
  pass: ['passer', 'receiver', 'tackler'],
  run: ['carrier', 'tackler'],
  kick: ['kicker', 'returner', 'tackler'],
});
// Which team a role plays for: the acting side's own, or the other.
const OWN = Object.freeze({ passer: true, receiver: true, carrier: true, kicker: true });

/**
 * The key players of a play: [{ id, role, team }]. Read from `event.players` in the order the contract gives
 * (passer, receiver, then the defender; carrier, tackler; kicker, returner, tackler), or taken as they are from
 * `event.roles` when the engine's adapter names them itself.
 */
export function playRoles(event) {
  if (Array.isArray(event.roles)) return event.roles;
  const path = cleanPath(event.path),
    shape = shapeOf(event, path),
    sack = shape === 'run' && (event.kind === 'sack' || !!firstPoint(path, ['sack'])),
    picked = shape === 'pass' && !!firstPoint(path, ['intercept']);
  return (event.players ?? []).slice(0, ROLES[shape].length).map((id, i) => {
    const slot = ROLES[shape][i],
      role = sack && slot === 'carrier' ? 'passer' : picked && slot === 'receiver' ? 'defender' : slot,
      // on a kick the coverage man is the kicking side's; after an interception the passer's side makes the tackle
      own = shape === 'kick' ? slot !== 'returner' : picked ? slot !== 'receiver' : !!OWN[slot];
    return { id, role, team: own ? event.side : otherSide(event.side) };
  });
}

const inBounds = y => clamp(y, SIDELINE_ROOM, FOOTBALL_FIELD.width - SIDELINE_ROOM);
const lerp = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
const share = (time, end) => (end > 0 ? clamp(time / end, 0, 1) : 1);
const outward = y => (y >= MID ? 1 : -1);
// Running from `start` to be at `meet` when its time comes, then staying there.
const converge = (start, meet, time) => lerp(start, meet, share(time, meet.t));
const stoppedAt = path => firstPoint(path, STOPPED) ?? path.at(-1);

// Each role's place at `time`: { x, y, ball } (ball: he is holding it).
const PLACE = {
  passer(path, ball, time) {
    const thrown = firstPoint(path, ['throw']);
    return thrown && time > thrown.t
      ? { x: thrown.x, y: thrown.y, ball: false }
      : { x: ball.x, y: ball.y, ball: true };
  },
  carrier(path, ball, time) {
    const given = firstPoint(path, ['handoff']);
    return given && time < given.t
      ? { x: given.x, y: given.y, ball: false }
      : { x: ball.x, y: ball.y, ball: true };
  },
  receiver(path, ball, time) {
    const target = firstPoint(path, ['catch', 'incomplete']);
    if (!target) return null;
    if (target.a === 'catch' && time > target.t) return { x: ball.x, y: ball.y, ball: true };
    const start = { x: path[0].x, y: inBounds(target.y + outward(target.y) * RECEIVER_SPLIT) };
    return { ...converge(start, target, time), ball: false };
  },
  // the defender who takes the ball away: he breaks on it, then carries it back
  defender(path, ball, time) {
    const taken = firstPoint(path, ['intercept', 'recover']);
    if (!taken) return null;
    if (time > taken.t) return { x: ball.x, y: ball.y, ball: true };
    const start = { x: taken.x + PURSUIT.x, y: inBounds(taken.y - outward(taken.y) * PURSUIT.y) };
    return { ...converge(start, taken, time), ball: false };
  },
  kicker(path) {
    const kicked = firstPoint(path, ['kick', 'punt']) ?? path[0];
    return { x: kicked.x, y: kicked.y, ball: false };
  },
  returner(path, ball, time) {
    const fielded = firstPoint(path, ['field']);
    if (!fielded) return null;
    return time > fielded.t
      ? { x: ball.x, y: ball.y, ball: true }
      : { x: fielded.x, y: fielded.y, ball: false };
  },
  tackler(path, ball, time, shape) {
    const missed = firstPoint(path, ['incomplete']),
      stop = missed ?? stoppedAt(path),
      // the way he faces the play: upfield of a run or a pass, behind a return
      from = firstPoint(path, ['intercept', 'recover', 'field']) ? -1 : 1,
      // where he ends: a step from the ball, on the side he came from, so the two dots stand shoulder to shoulder
      meet = { x: stop.x + from * BESIDE, y: stop.y - outward(stop.y) * BESIDE, t: stop.t },
      kicked = firstPoint(path, ['kick', 'punt']),
      start =
        stop.a === 'sack'
          ? { x: path[0].x + RUSH.x, y: inBounds(stop.y + RUSH.y) }
          : shape === 'kick' && kicked
            ? { x: kicked.x + COVERAGE.x, y: inBounds(stop.y + COVERAGE.y) }
            : { x: stop.x + from * PURSUIT.x, y: inBounds(stop.y - outward(stop.y) * PURSUIT.y) };
    return { ...converge(start, meet, time), ball: false };
  },
};

/**
 * Where the key players are `time` seconds into the play: [{ id, role, team, x, y, ball }], in the event's yards.
 * A role the path has no place for (a returner on a touchback) is left out.
 */
export function actorsAt(event, time) {
  const path = cleanPath(event.path);
  if (!path.length) return [];
  const ball = ballAt(path, time, travel),
    shape = shapeOf(event, path);
  return playRoles(event).flatMap(actor => {
    const place = PLACE[actor.role]?.(path, ball, time, shape);
    return place ? [{ ...actor, ...place }] : [];
  });
}

const yards = n => Math.round(Math.abs(n));

/**
 * The words for a play's result, shown as it resolves: { key, params, tone }. The keys are labels.js's
 * (`field2d.result.*`); tone is the bar's, for the plate's colour.
 */
export function playResult(event, bar) {
  const path = cleanPath(event.path),
    has = a => !!firstPoint(path, [a]),
    result = (name, params = {}) => ({ key: `field2d.result.${name}`, params, tone: bar.tone }),
    kickedTo = firstPoint(path, ['field', 'touchback', 'faircatch', 'down', 'oob']),
    kickYards = kickedTo ? yards(kickedTo.x - (event.yardLine ?? path[0].x)) : yards(event.gain ?? 0);
  if (bar.penalty) return result('flag');
  if (has('intercept')) return result('interception');
  if (has('recover')) return result('fumble');
  if (bar.tone === 'turnover') return result(event.down === 4 ? 'downs' : 'turnover');
  if (has('safety') || event.kind === 'safety') return result('safety');
  if (event.kind === 'fg') return result(bar.tone === 'score' ? 'fieldGoal' : 'noGood');
  if (TRY_KINDS.includes(event.kind)) return result(bar.tone === 'score' ? 'good' : 'noGood');
  if (bar.tone === 'score') return result('touchdown');
  if (has('touchback')) return result('touchback');
  if (event.kind === 'punt') return result('punt', { n: kickYards });
  if (event.kind === 'kickoff') return result('kick', { n: kickYards });
  if (event.kind === 'sack' || has('sack')) return result('sack', { n: yards(event.gain ?? 0) });
  if (has('incomplete')) return result('incomplete');
  if (event.gain > 0) return result('gain', { n: yards(event.gain) });
  if (event.gain < 0) return result('loss', { n: yards(event.gain) });
  return result('noGain');
}
