// The soccer renderer for the 2D field view (view.js): the pitch, the play being drawn and the shots of the match so
// far. This file is the renderer's logic, with no DOM (tests/soccerField.test.js reads its scene); soccerPlay.js reads
// one event and soccerDraw.js paints. docs/multisport/field2d.md lists what a renderer provides.
//
// Units are the engine contract's: the pitch is 0 to 100 long and 0 to 100 wide, and home attacks left to right all
// match, so a path is drawn as it is given (no turning by side, unlike football.js). It is drawn in the proportions
// of a 105 by 68 m pitch.
//
// What is drawn, all from the event and the events before it:
//   the pitch       mown stripes, the markings, both goals with their nets, each team's letters in the half it defends
//   the elevens     when the event carries `shape` ({ home, away }: [{ id, x, y, keeper }], where each player of the
//                   eleven stands, home's round and away's diamond-shaped so colour is never the only cue): the two
//                   shapes follow the ball up and down the pitch, as the engine's own picture of a phase does
//   the play        the ball along its path (lofted off its shadow for a cross or a long ball), the stretch covered,
//                   and the players the event names, who come to the ball as it reaches them; the one the play
//                   belongs to is named on a plate
//   a goal          the ball does not stop on the line: it carries on into the net, which gives where it is hit, and
//                   drops, bounces and rolls inside the goal until it lies still (soccerNet.js); the play lasts
//                   that much longer, and a goal at rest shows the ball lying in the net
//   the shot        a ring where it was struck, its area the chance's expected goals (event.xg), gold once it is a
//                   goal, with the number beside it; the earlier shots of the match stay as faint rings
//   the result      a word on a plate where the play was decided; an event with no place on the pitch (a card, a
//                   change, a whistle) says its word across the middle
// Under the canvas the view writes cells(): the minute, and both teams' shots and shots on target.
//
// Path actions; any other is a pass along the ground:
//   cross, long, clear, corner, goalkick, lob    the ball is lofted to the next point
//   goal, save, miss, block, out, offside, foul, tackle, intercept, clear, claim   the play is decided here
import { clamp, soccerHeight, soccerLayout } from './geometry.js';
import { ballAt, cleanPath, onField, pathDuration, trailTo } from './path.js';
import { bannerOf, castOf, decided, isStrike, playResult, shotPoint, soccerTravel } from './soccerPlay.js';
import { SHOT_KINDS } from '../../sports/soccer/rules.js';
import { paintSoccer, shapeOf } from './soccerDraw.js';
import { nettedAt, netSeconds } from './soccerNet.js';
import { soccerLabel } from './soccerLabels.js';

export { soccerTravel } from './soccerPlay.js';

const SIDES = ['home', 'away'];
/* How the two shapes follow the ball. The soccer engine pictures a phase with each outfield player half the way the
   ball has gone from the middle of the pitch (cast.js SHAPE.follow). Drawn as a plain shift that would walk a back
   four off the pitch, so the picture squeezes instead: a team falling back closes up towards its own goal line
   (`back`: the ball's distance behind the middle that halves the shape's depth twice over), one pushing up closes up
   towards the other (`up`), and it leans a little to the ball's side (`across`). A keeper stays by his goal. */
const FOLLOW = { share: 0.5, back: 55, up: 70, across: 0.12, keeper: 0.08, own: 3, far: 97, edge: 2 };
const RUN_S = 1.2;
/* The engine tells a match as phases, and the next one need not start where the last ended: 4 m from it as a rule,
   but over 10 m one time in six (a goal kick, a throw-in taken upfield), and the elevens' shapes turn round with the
   ball. So an event opens with everybody where the last
   one left him, and the elevens walk to their places over its first `walk` seconds (a short event: over `share` of
   it, so everybody has arrived before it ends; one with no path at all: over `still` seconds from its whistle,
   inside the time the view holds a result). Nothing travels in reduced motion, so nobody walks then. */
const SETTLE = { walk: 0.9, share: 0.7, still: 0.6 };
const NO_TALLY = Object.freeze({ shots: 0, onTarget: 0 });
const EMPTY_MODEL = Object.freeze({ last: null, lastOnField: null, before: null, shots: Object.freeze([]) });
const EMPTY_CELL = '–';

/** Three events in the contract's shape, for the preview page and as an example of what this draws. */
export const SOCCER_SAMPLE = Object.freeze([
  {
    n: 0,
    clock: { period: 1, sec: 252 },
    minute: 5,
    side: 'home',
    kind: 'save',
    text: { key: 'soccer.pbp.save.1', params: { name: 'J. Ortiz', min: 5 } },
    players: [9, 7],
    score: { home: 0, away: 0 },
    xg: 0.14,
    path: [
      { x: 38, y: 62, t: 0, a: 'pass' },
      { x: 55, y: 30, t: 1.4, a: 'pass' },
      { x: 74, y: 22, t: 2.8, a: 'cross' },
      { x: 88, y: 46, t: 4.3, a: 'shot' },
      { x: 99, y: 49, t: 4.8, a: 'save' },
    ],
  },
  {
    n: 1,
    clock: { period: 1, sec: 300 },
    minute: 6,
    side: 'home',
    kind: 'goal',
    text: { key: 'soccer.pbp.goal.1', params: { name: 'D. Mbeki', min: 6 } },
    players: [5, 10],
    score: { home: 1, away: 0 },
    xg: 0.31,
    path: [
      { x: 100, y: 0, t: 0, a: 'corner' },
      { x: 91, y: 44, t: 1.9, a: 'shot' },
      { x: 100, y: 52, t: 2.3, a: 'goal' },
    ],
  },
  {
    n: 2,
    clock: { period: 1, sec: 395 },
    minute: 7,
    side: 'away',
    kind: 'miss',
    text: { key: 'soccer.pbp.miss.1', params: { name: 'L. Haas', min: 7 } },
    players: [19],
    score: { home: 1, away: 0 },
    xg: 0.06,
    path: [
      { x: 60, y: 50, t: 0, a: 'pass' },
      { x: 44, y: 70, t: 1.5, a: 'long' },
      { x: 18, y: 58, t: 3.4, a: 'shot' },
      { x: 0, y: 36, t: 4.1, a: 'miss' },
    ],
  },
]);

const finite = v => typeof v === 'number' && Number.isFinite(v);
// A shot of the match as the pitch marks it (a kick of the shootout is no shot of the match).
function markOf(event) {
  const struck = shotPoint(event);
  if (!struck || !SHOT_KINDS.includes(event.kind) || !finite(event.xg)) return null;
  return {
    n: event.n,
    x: struck.x,
    y: struck.y,
    t: struck.t,
    xg: event.xg,
    side: event.side,
    goal: event.kind === 'goal',
    onTarget: event.kind === 'goal' || event.kind === 'save',
  };
}

/** Everything read from the events so far, worked out once per play: the last event with a place on the pitch (the
    ball rests where it ended), the one with a place on the pitch before the last event (where it left the players)
    and every shot of the match. */
function model(events) {
  return Object.freeze({
    last: events.at(-1) ?? null,
    lastOnField: events.findLast(onField) ?? null,
    before: events.slice(0, -1).findLast(onField) ?? null,
    shots: Object.freeze(events.map(markOf).filter(Boolean)),
  });
}

const ease = k => 1 - (1 - k) ** 3;
const mix = (a, b, k) => (k >= 1 ? b : a + (b - a) * k); // exactly there once arrived
// Where a player of an eleven stands with the ball at (ballX, ballY), in the pitch's frame: his slot, squeezed the
// way the ball has gone. Worked out in his own team's frame (its own goal line at 0), then turned back.
function standing(spot, side, ball) {
  const own = side === 'home' ? v => v : v => 100 - v,
    x = own(spot.x),
    shift = (own(ball.x) - 50) * FOLLOW.share,
    lean = (ball.y - 50) * FOLLOW.across;
  if (spot.keeper)
    return { x: own(clamp(x + shift * FOLLOW.keeper, FOLLOW.edge, 100 - FOLLOW.edge)), y: spot.y };
  const moved =
    shift < 0
      ? FOLLOW.own + (x - FOLLOW.own) * (1 + shift / FOLLOW.back)
      : FOLLOW.far - (FOLLOW.far - x) * (1 - shift / FOLLOW.up);
  return {
    x: own(clamp(moved, FOLLOW.edge, 100 - FOLLOW.edge)),
    y: clamp(spot.y + lean, FOLLOW.edge, 100 - FOLLOW.edge),
  };
}
const validShape = shape => !!shape && SIDES.every(side => Array.isArray(shape[side]));

// The dots: both elevens where they stand, and the players the event names where the ball finds them. A named
// player starts from his place in the shape (or appears, when the event carries no shape) RUN_S before the ball
// reaches him.
function dotsOf(shape, cast, time, ball) {
  const named = new Map(cast.map(c => [c.id, c])),
    arrived = c => clamp(1 - (c.t - time) / RUN_S, 0, 1),
    dots = [];
  if (validShape(shape))
    for (const side of SIDES)
      for (const spot of shape[side]) {
        const at = standing(spot, side, ball),
          role = named.get(spot.id);
        named.delete(spot.id);
        if (!role) {
          dots.push({ id: spot.id, team: side, x: at.x, y: at.y, named: false, key: false, alpha: 1 });
          continue;
        }
        const k = ease(arrived(role));
        dots.push({
          id: spot.id,
          team: side,
          x: mix(at.x, role.x, k),
          y: mix(at.y, role.y, k),
          role: role.role,
          named: true,
          key: role.key,
          there: time >= role.t,
          alpha: 1,
        });
      }
  for (const role of named.values()) {
    const k = arrived(role);
    if (k <= 0) continue;
    dots.push({
      id: role.id,
      team: role.team,
      x: role.x,
      y: role.y,
      role: role.role,
      named: true,
      key: role.key,
      there: time >= role.t,
      alpha: ease(k),
    });
  }
  return dots;
}

// Where the event before left everybody, by id: its last frame, with the eleven as it stands now (an earlier event of
// a match opened again carries no shape of its own).
function leftBy(before, shape, sideOf) {
  const path = cleanPath(before.path),
    ball = ballAt(path, Infinity, soccerTravel);
  return new Map(
    dotsOf(before.shape ?? shape, castOf(before, sideOf), Infinity, ball ?? { x: 50, y: 50 }).map(d => [
      d.id,
      d,
    ]),
  );
}
// The dots of a moment, each on his way from where the last event left him: `k` of the way, 1 once arrived.
function walking(dots, left, k) {
  if (k >= 1) return dots;
  return dots.map(d => {
    const was = left.get(d.id);
    return was ? { ...d, x: mix(was.x, d.x, k), y: mix(was.y, d.y, k) } : d;
  });
}

function tallyOf(shots, upTo) {
  const tally = { home: { ...NO_TALLY }, away: { ...NO_TALLY } };
  for (const shot of shots) {
    if (shot.n === upTo) continue;
    tally[shot.side].shots += 1;
    tally[shot.side].onTarget += shot.onTarget ? 1 : 0;
  }
  return tally;
}

/**
 * What a frame shows, in pitch units: the ball, the stretch of path covered, the dots, the shot's marker, the earlier
 * shots, the result once resolved, the banner of an event with no place on the pitch, and the names to write. Pure,
 * so tests and snapshot() read it.
 */
export function soccerScene(frame) {
  const m = frame.model ?? EMPTY_MODEL,
    event = frame.event ?? null,
    sideOf = id => frame.env?.playerOf?.(id)?.side ?? null,
    nameOf = id => frame.env?.playerOf?.(id)?.name ?? '',
    idle = {
      idle: true,
      minute: null,
      ball: null,
      net: null,
      trail: [],
      dots: [],
      shot: null,
      past: m.shots,
      result: null,
      banner: null,
      tags: [],
      tally: tallyOf(m.shots, null),
    };
  if (!event) return idle;
  const live = onField(event),
    shown = live ? event : m.lastOnField,
    path = cleanPath(shown?.path),
    time = live ? frame.pathTime : Infinity,
    at = ballAt(path, time, soccerTravel),
    netted = nettedAt(shown, time), // a goal's ball, once it is over the line
    cast = live ? castOf(event, sideOf) : [],
    shape = event.shape ?? shown?.shape ?? null,
    placed = dotsOf(shape, cast, time, at ?? { x: 50, y: 50 }),
    // an event that goes nowhere (a foul as the free kick is taken) has no path to walk along: its walk is timed from
    // the moment it is decided, and done before the view lets go of it
    length = pathDuration(path),
    walk = length > 0 ? Math.min(SETTLE.walk, length * SETTLE.share) : SETTLE.still,
    clock = length > 0 ? time : (frame.sinceResolved ?? Infinity),
    arriving = live && m.before && !frame.reduced && !frame.atRest && clock < walk,
    dots = arriving ? walking(placed, leftBy(m.before, shape, sideOf), ease(clock / walk)) : placed,
    mark = live ? markOf(event) : null,
    struck = live && isStrike(event) ? shotPoint(event) : null,
    stop = path.find(p => p.t >= decided(shown ?? {})) ?? path.at(-1) ?? null,
    word = live && frame.resolved ? playResult(event) : null,
    banner = live ? null : bannerOf(event),
    // the name of the player the play belongs to once the ball is with him; the one who stopped it once it is decided
    tags = dots
      .filter(d => d.named && (d.key ? d.there : frame.resolved && ['keeper', 'defender'].includes(d.role)))
      .map(d => ({ id: d.id, team: d.team, x: d.x, y: d.y, name: nameOf(d.id), key: d.key }))
      .filter(tag => tag.name);
  return {
    idle: false,
    minute: event.minute ?? null,
    ball: netted ? netted.ball : at ? { x: at.x, y: at.y, h: at.h, air: at.air } : null,
    net: netted ? netted.net : null,
    trail: live ? trailTo(path, time, soccerTravel).map(seg => ({ ...seg, side: event.side })) : [],
    dots,
    shot:
      struck && time >= struck.t && finite(event.xg)
        ? {
            x: struck.x,
            y: struck.y,
            xg: event.xg,
            side: event.side,
            goal: frame.resolved && (event.kind === 'goal' || (event.kind === 'pk' && !!event.chance?.made)),
            decided: !!frame.resolved,
          }
        : null,
    past: m.shots.filter(shot => shot.n !== event.n || !live),
    result: word && stop ? { ...word, x: stop.x, y: stop.y } : null,
    banner: banner ? { ...banner, name: banner.id == null ? '' : nameOf(banner.id) } : null,
    tags,
    // the count does not run ahead of the play: it takes the shot in once it is decided
    tally: tallyOf(m.shots, mark && !frame.resolved ? event.n : null),
  };
}

const pairText = (label, tally, key) => label('pair', { home: tally.home[key], away: tally.away[key] });

export const soccer = Object.freeze({
  id: 'soccer',
  heightFor: soccerHeight,
  /** A play's seconds along its path (a goal's with the ball's time in the net), and when its outcome is decided. */
  plan: event => ({
    duration: pathDuration(cleanPath(event.path)) + netSeconds(event),
    decidedAt: decided(event),
  }),
  model,
  draw(c, frame) {
    paintSoccer(c, frame, soccerScene(frame), soccerLayout(frame.width, frame.height));
  },
  /** The cells under the pitch: the minute, and both teams' shots and shots on target (home first). */
  cells(frame) {
    const { minute, tally } = soccerScene(frame),
      label = soccerLabel(frame.env),
      { up } = frame.env;
    return [
      {
        id: 'minute',
        label: up(label('minute')),
        value: minute == null ? EMPTY_CELL : label('minuteValue', { min: minute }),
      },
      { id: 'shots', label: up(label('shots')), value: pairText(label, tally, 'shots') },
      { id: 'onTarget', label: up(label('onTarget')), value: pairText(label, tally, 'onTarget') },
    ];
  },
  legend: () => [],
  /** The pitch in words, for the canvas's label: the minute and the shots so far. */
  summary(frame) {
    const { idle, minute, tally } = soccerScene(frame),
      label = soccerLabel(frame.env),
      pitch = frame.env.label('field2d.aria.soccer');
    if (idle) return `${pitch} ${frame.env.label('field2d.aria.waiting')}`;
    return [
      pitch,
      minute == null ? '' : `${label('minute')}: ${label('minuteValue', { min: minute })}.`,
      `${label('shots')}: ${pairText(label, tally, 'shots')}.`,
    ]
      .filter(Boolean)
      .join(' ');
  },
  /** What is drawn, in pitch units: for tests and for checking a play by hand. */
  snapshot(frame) {
    const scene = soccerScene(frame);
    return {
      n: frame.event?.n ?? null,
      pathTime: frame.pathTime,
      resolved: frame.resolved,
      ball: scene.ball ? { x: scene.ball.x, y: scene.ball.y, h: scene.ball.h } : null,
      dots: scene.dots.length,
      shapes: { home: shapeOf(frame.env, 'home'), away: shapeOf(frame.env, 'away') },
      named: scene.dots
        .filter(d => d.named)
        .map(d => ({ id: d.id, role: d.role, team: d.team, x: d.x, y: d.y })),
      shot: scene.shot
        ? { x: scene.shot.x, y: scene.shot.y, xg: scene.shot.xg, goal: scene.shot.goal }
        : null,
      shots: scene.past.length,
      result: scene.result?.key ?? null,
      banner: scene.banner?.key ?? null,
    };
  },
});
