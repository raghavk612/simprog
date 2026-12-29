// The play the football stage runs: a shotgun pass for a touchdown, as data (src/sports/stage/track.js says how a
// play is written). Eleven Kangs on offense, going towards +x, against a 4-3 with two deep safeties. The line holds,
// the quarterback drops and throws the post to the split end, who beats his corner and the free safety (who bit on
// the slot's crossing route) and runs it in. No Three.js: node's tests check it.
import { YD, FIELD } from './field.js';

const LOS = 2; // the line of scrimmage, yards past midfield
const AHEAD = Math.PI / 2, // facing +x, the way the offense goes
  BACK = -Math.PI / 2;
export const BEATS = Object.freeze({
  snap: 2.6,
  set: 4.4,
  wind: 5.0,
  release: 5.3,
  catch: 6.7,
  score: 9.7,
  end: 12.4,
});
const B = BEATS;

// [t, yards past the line, yards across (+ towards the near sideline), act, face?]
const keys = rows =>
  rows.map(([t, x, z, act, face]) => ({
    t,
    x: (LOS + x) * YD,
    z: z * YD,
    act,
    ...(face === undefined ? {} : { face }),
  }));
const actor = (id, team, number, rows) => ({ id, team, number, keys: keys(rows) });

// A lineman of ours: down in his stance, a step back at the snap, then holding his block until the ball is gone.
const blocker = (id, number, z) =>
  actor(id, 'kangs', number, [
    [0, 0, z, 'threePoint', AHEAD],
    [B.snap, 0, z, 'backpedal'],
    [B.snap + 0.7, -1.2, z * 1.04, 'block', AHEAD],
    [B.catch + 0.3, -1.2, z * 1.04, 'jog'],
    [B.score, 4, z, 'celebrate', AHEAD],
    [B.end, 4, z, 'celebrate', AHEAD],
  ]);
// One of their linemen: off the ball at the snap into the blocker in front of him, then after the play.
const rusher = (id, number, z) =>
  actor(id, 'opponent', number, [
    [0, 1, z, 'threePoint', BACK],
    [B.snap, 1, z, 'run'],
    [B.snap + 0.6, 0.15, z * 1.04, 'block', BACK],
    [B.catch + 0.3, 0.15, z * 1.04, 'jog'],
    [B.score, 9, z - 2, 'stand', AHEAD],
    [B.end, 9, z - 2, 'stand', AHEAD],
  ]);

/** The play: { duration, actors, ball } in metres. */
export function footballPlay() {
  const actors = [
    blocker('C', 55, 0),
    blocker('LG', 66, -1.7),
    blocker('RG', 64, 1.7),
    blocker('LT', 72, -3.4),
    blocker('RT', 78, 3.4),
    actor('QB', 'kangs', 8, [
      [0, -5, 0, 'ready', AHEAD],
      [B.snap + 0.35, -5, 0, 'backpedal'],
      [B.set, -8.5, 0, 'set', AHEAD - 0.3],
      [B.wind, -8.5, 0, 'throw', AHEAD - 0.3],
      [B.wind + 0.7, -8.5, 0, 'stand', AHEAD - 0.3],
      [B.score, -8.5, 0, 'celebrate', AHEAD],
      [B.end, -8.5, 0, 'celebrate', AHEAD],
    ]),
    actor('RB', 'kangs', 22, [
      [0, -5, 2, 'ready', AHEAD],
      [B.snap, -5, 2, 'run'],
      [4.2, -3, 8, 'run'],
      [5.6, 2, 13, 'jog'],
      [B.score, 9, 14, 'celebrate', AHEAD],
      [B.end, 9, 14, 'celebrate', AHEAD],
    ]),
    actor('TE', 'kangs', 85, [
      [0, 0, 5.2, 'threePoint', AHEAD],
      [B.snap, 0, 5.2, 'run'],
      [4.6, 9, 6, 'run'],
      [B.catch, 15, 3, 'jog'],
      [B.score, 24, 2, 'celebrate', AHEAD],
      [B.end, 24, 2, 'celebrate', AHEAD],
    ]),
    // the split end: the post, the catch in stride, and in
    actor('X', 'kangs', 5, [
      [0, 0, -21, 'ready', AHEAD],
      [B.snap, 0, -21, 'run'],
      [4.7, 14, -21, 'run'],
      [6.2, 23, -15, 'reach'],
      [B.catch, 26, -13, 'carry'],
      [B.score, 52, -9, 'celebrate', BACK + 0.5],
      [B.end, 52, -9, 'celebrate', BACK + 0.5],
    ]),
    actor('Z', 'kangs', 12, [
      [0, -1, 21, 'ready', AHEAD],
      [B.snap, -1, 21, 'run'],
      [4.6, 12, 21, 'run'],
      [5.4, 13, 24.5, 'jog'],
      [B.score, 26, 23, 'celebrate', AHEAD],
      [B.end, 26, 23, 'celebrate', AHEAD],
    ]),
    actor('H', 'kangs', 17, [
      [0, -1, -13, 'ready', AHEAD],
      [B.snap, -1, -13, 'run'],
      [3.6, 5, -12, 'run'],
      [5.2, 12, -4, 'run'],
      [B.catch, 20, 2, 'run'],
      [B.score, 40, -3, 'jog'],
      [11.2, 48, -7, 'celebrate', AHEAD],
      [B.end, 48, -7, 'celebrate', AHEAD],
    ]),

    rusher('DT1', 93, -1.3),
    rusher('DT2', 97, 1.3),
    rusher('DE1', 90, -4.4),
    // the end on the open side comes round the tackle and gets near the quarterback as he lets go
    actor('DE2', 'opponent', 91, [
      [0, 1, 6.4, 'threePoint', BACK],
      [B.snap, 1, 6.4, 'run'],
      [3.6, -2.5, 7.6, 'run'],
      [B.release + 0.2, -6.6, 2.6, 'stand', BACK - 0.6],
      [B.end, -6.6, 2.6, 'stand', AHEAD],
    ]),
    actor('WLB', 'opponent', 52, [
      [0, 4.5, -9, 'ready', BACK],
      [B.snap, 4.5, -9, 'backpedal'],
      [B.set, 8, -8, 'run'],
      [5.2, 10.5, -5, 'run'],
      [B.catch, 19, 0.5, 'jog'],
      [B.score, 31, -2, 'stand', AHEAD],
      [B.end, 31, -2, 'stand', AHEAD],
    ]),
    actor('MLB', 'opponent', 50, [
      [0, 4.5, 0, 'ready', BACK],
      [B.snap, 4.5, 0, 'backpedal'],
      [B.set, 8.5, 0, 'run'],
      [B.catch, 17, -5, 'run'],
      [B.score, 37, -8, 'jog'],
      [11, 43, -8, 'stand', AHEAD],
      [B.end, 43, -8, 'stand', AHEAD],
    ]),
    actor('SLB', 'opponent', 44, [
      [0, 4.5, 7, 'ready', BACK],
      [B.snap, 4.5, 7, 'backpedal'],
      [B.set, 8, 7, 'run'],
      [B.catch, 14, 4.5, 'jog'],
      [B.score, 25, 4, 'stand', AHEAD],
      [B.end, 25, 4, 'stand', AHEAD],
    ]),
    // the corner on the split end: beaten inside, a step and a half behind all the way
    actor('CB1', 'opponent', 21, [
      [0, 6, -20.5, 'ready', BACK],
      [B.snap, 6, -20.5, 'backpedal'],
      [4.7, 15.5, -21.5, 'run'],
      [B.catch, 24.5, -14.5, 'run'],
      [9.9, 49.5, -7.5, 'stand', AHEAD],
      [B.end, 49.5, -7.5, 'stand', AHEAD],
    ]),
    actor('CB2', 'opponent', 24, [
      [0, 6, 21, 'ready', BACK],
      [B.snap, 6, 21, 'backpedal'],
      [4.6, 13.5, 21.5, 'run'],
      [5.4, 14.5, 23.5, 'jog'],
      [B.score, 27, 21, 'stand', AHEAD],
      [B.end, 27, 21, 'stand', AHEAD],
    ]),
    actor('FS', 'opponent', 29, [
      [0, 14, -9, 'ready', BACK],
      [B.snap, 14, -9, 'backpedal'],
      [B.set, 18, -8, 'run'],
      [5.4, 20, -3.5, 'run'],
      [7.2, 30, -9.5, 'run'],
      [10.1, 50, -11.5, 'stand', AHEAD],
      [B.end, 50, -11.5, 'stand', AHEAD],
    ]),
    actor('SS', 'opponent', 33, [
      [0, 13, 9, 'ready', BACK],
      [B.snap, 13, 9, 'backpedal'],
      [B.set, 17.5, 9, 'run'],
      [B.catch, 24, 6, 'run'],
      [9.9, 46, -3, 'stand', AHEAD],
      [B.end, 46, -3, 'stand', AHEAD],
    ]),
  ];
  const at = (x, y, z) => [(LOS + x) * YD, y, z * YD];
  return {
    duration: B.end,
    actors,
    ball: [
      { t0: 0, t1: B.snap, at: at(0.3, 0.1, 0) },
      { t0: B.snap, t1: B.snap + 0.35, from: at(0.3, 0.1, 0), to: at(-4.7, 1.05, 0), apex: 0.25 },
      { t0: B.snap + 0.35, t1: B.release, held: 'QB' },
      { t0: B.release, t1: B.catch, from: at(-8.2, 2.1, -0.2), to: at(26, 2.0, -13), apex: 4.6 },
      { t0: B.catch, t1: B.end, held: 'X' },
    ],
  };
}
/** The field's half sizes inside the lines, in metres: the play's bounds. */
export const BOUNDS = Object.freeze([(FIELD.long / 2) * YD, (FIELD.wide / 2) * YD]);
/** The players standing by each bench: [x, z, team] in metres, the Kangs on the far side. */
export function sidelines() {
  const side = (FIELD.wide / 2 + 3) * YD,
    spots = [-9, -6.5, -4, -1.5, 1.2, 3.6, 6.4, 9];
  return [
    ...spots.map((x, i) => ({ x: x * 1.5, z: -side - (i % 2) * 0.7, team: 'kangs', face: 0 })),
    ...spots
      .slice(1, 7)
      .map((x, i) => ({ x: x * 1.5, z: side + (i % 2) * 0.7, team: 'opponent', face: Math.PI })),
  ];
}
