// The move the soccer stage runs: the Kangs, in a 4-3-3 and going towards +x, pass out from the back, through
// midfield and down the right, and the cross is volleyed in. Against a 4-4-2. As data (src/sports/stage/track.js says
// how a play is written), in metres, with no Three.js: node's tests check it.
import { PITCH } from './pitch.js';
import { nettedShot } from './net.js';

const AHEAD = Math.PI / 2, // facing +x, the way the Kangs attack
  BACK = -Math.PI / 2;
const towards = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]);
/** The moments of the move, in seconds. */
export const BEATS = Object.freeze({
  out: 1.1,
  mid: 3.5,
  wide: 5.4,
  cross: 7.9,
  shot: 8.9,
  goal: 9.4,
  end: 12.8,
});
const B = BEATS;

const keys = rows =>
  rows.map(([t, x, z, act, face]) => ({ t, x, z, act, ...(face === undefined ? {} : { face }) }));
const actor = (id, team, number, rows, keeper = false) => ({ id, team, number, keeper, keys: keys(rows) });
// A Kang off the ball: he moves up with the play through `spots` ([t, x, z]) and joins the celebration.
const support = (id, number, [x, z], spots) =>
  actor(id, 'kangs', number, [
    [0, x, z, 'jog', AHEAD],
    ...spots.map(([t, sx, sz], i) => [t, sx, sz, i === spots.length - 1 ? 'celebrate' : 'jog', AHEAD]),
    [B.end, ...spots.at(-1).slice(1), 'celebrate', AHEAD],
  ]);
// One of theirs: he shifts with the ball through `spots` and stands once it is in.
const marker = (id, number, [x, z], spots) =>
  actor(id, 'opponent', number, [
    [0, x, z, 'jog', BACK],
    ...spots.map(([t, sx, sz], i) => [t, sx, sz, i === spots.length - 1 ? 'stand' : 'jog', BACK]),
    [B.end, ...spots.at(-1).slice(1), 'stand', BACK],
  ]);

/** The move: { duration, actors, ball, netAt } in metres. */
export function soccerPlay() {
  const from = {
    cb: [-26, 8],
    cm: [-10, 0],
    cm2: [-4, 2],
    am: [10, 13],
    am2: [16, 15],
    wing: [30, 25],
    wing2: [41, 24],
    nine: [43, 3.5],
  };
  const actors = [
    actor(
      'GK',
      'kangs',
      1,
      [
        [0, -46, 0, 'keeper', AHEAD],
        [B.goal + 0.2, -46, 0, 'celebrate', AHEAD],
        [B.end, -46, 0, 'celebrate', AHEAD],
      ],
      true,
    ),
    // the centre back who starts it
    actor('RCB', 'kangs', 5, [
      [0, ...from.cb, 'stand', towards(from.cb, from.cm)],
      [B.out - 0.3, ...from.cb, 'kick', towards(from.cb, from.cm)],
      [B.out + 0.2, ...from.cb, 'jog'],
      [B.shot, -10, 8, 'celebrate', AHEAD],
      [B.end, -10, 8, 'celebrate', AHEAD],
    ]),
    // the holding midfielder: takes it on the turn and plays it forward
    actor('CM', 'kangs', 6, [
      [0, ...from.cm, 'stand', BACK + 0.4],
      [2.3, ...from.cm, 'jog'],
      [B.mid - 0.3, ...from.cm2, 'kick', towards(from.cm2, from.am)],
      [B.mid + 0.2, ...from.cm2, 'jog'],
      [B.shot, 14, 0, 'celebrate', AHEAD],
      [B.end, 14, 0, 'celebrate', AHEAD],
    ]),
    // the playmaker: comes to it, carries it, and finds the winger
    actor('AM', 'kangs', 10, [
      [0, 0, 11, 'stand', BACK + 0.6],
      [B.out, 0, 11, 'jog'],
      [4.2, ...from.am, 'jog'],
      [B.wide - 0.3, ...from.am2, 'kick', towards(from.am2, from.wing)],
      [B.wide + 0.2, ...from.am2, 'jog'],
      [B.shot, 31, 13, 'celebrate', AHEAD],
      [B.end, 31, 13, 'celebrate', AHEAD],
    ]),
    // the right winger: runs on to it, to the byline, and crosses
    actor('RW', 'kangs', 7, [
      [0, 14, 24, 'stand', BACK + 0.9],
      [4.3, 14, 24, 'run'],
      [6.3, ...from.wing, 'run'],
      [B.cross - 0.3, ...from.wing2, 'kick', towards(from.wing2, from.nine)],
      [B.cross + 0.2, ...from.wing2, 'jog'],
      [B.goal + 0.3, 44, 17, 'celebrate', BACK + 0.4],
      [B.end, 44, 17, 'celebrate', BACK + 0.4],
    ]),
    // the striker: arrives on the cross, volleys, and runs to the corner
    actor('ST', 'kangs', 9, [
      [0, 18, 2, 'stand', BACK + 0.5],
      [B.mid, 18, 2, 'jog'],
      [6.3, 30, 5, 'run'],
      [B.shot - 0.3, ...from.nine, 'kick', AHEAD - 0.5],
      [B.shot + 0.25, ...from.nine, 'stand', AHEAD],
      [B.goal + 0.2, ...from.nine, 'run'],
      [11.5, 46, -13, 'celebrate', BACK],
      [B.end, 46, -13, 'celebrate', BACK],
    ]),
    support(
      'LW',
      11,
      [14, -24],
      [
        [B.cross, 34, -14],
        [B.shot, 40, -7],
        [11.5, 44, -10],
      ],
    ),
    support(
      'LCM',
      8,
      [-2, -12],
      [
        [B.wide, 12, -10],
        [B.shot, 26, -8],
        [11.6, 41, -12],
      ],
    ),
    support(
      'RB',
      2,
      [-22, 22],
      [
        [6.3, 4, 27],
        [B.shot, 20, 27],
      ],
    ),
    support('LB', 3, [-22, -22], [[B.shot, -8, -22]]),
    support('LCB', 4, [-26, -8], [[B.shot, -12, -8]]),

    actor(
      'oGK',
      'opponent',
      1,
      [
        [0, 50.8, 0, 'keeper', BACK],
        [B.cross, 50.8, 0, 'jog', BACK],
        [B.shot, 50.8, 1.6, 'keeper', BACK],
        [B.goal + 0.3, 50.8, 1.6, 'stand', BACK],
        [B.end, 50.8, 1.6, 'stand', BACK],
      ],
      true,
    ),
    marker('oRB', 2, [34, -22], [[B.shot, 40, -17]]),
    marker('oCB1', 5, [36, -7], [[B.shot, 46.5, -2]]),
    marker(
      'oCB2',
      4,
      [36, 7],
      [
        [B.cross, 42, 6.5],
        [B.shot, 45.2, 5.6],
      ],
    ),
    marker(
      'oLB',
      3,
      [34, 22],
      [
        [6.3, 38, 23],
        [B.cross - 0.3, 43.4, 22.4],
      ],
    ),
    marker('oLM', 11, [20, -24], [[B.shot, 30, -18]]),
    marker(
      'oCM1',
      8,
      [16, -8],
      [
        [B.mid, 4, -4],
        [B.shot, 28, -4],
      ],
    ),
    marker(
      'oCM2',
      6,
      [16, 8],
      [
        [4.3, 12.5, 10],
        [B.shot, 30, 9],
      ],
    ),
    marker(
      'oRM',
      7,
      [20, 24],
      [
        [B.wide, 24, 21],
        [B.cross, 36, 20],
      ],
    ),
    marker(
      'oST1',
      9,
      [-4, -5],
      [
        [2.3, -14, -6],
        [B.shot, -6, -4],
      ],
    ),
    marker(
      'oST2',
      10,
      [-4, 6],
      [
        [B.out, -9, 6.5],
        [B.shot, -6, 6],
      ],
    ),
  ];
  const ground = ([x, z], lead, to) => {
      const a = towards([x, z], to);
      return [x + Math.sin(a) * lead, 0.11, z + Math.cos(a) * lead];
    },
    // the volley: low and across the keeper, over the line a metre and a half up, then whatever the net does with it
    shot = {
      t0: B.shot,
      t1: B.goal,
      from: [from.nine[0] + 0.5, 0.45, from.nine[1] + 0.1],
      to: [PITCH.long / 2, 1.6, -0.4],
      apex: 0.25,
    },
    net = nettedShot(shot, PITCH.long / 2);
  return {
    duration: B.end,
    actors,
    ball: [
      { t0: 0, t1: B.out, feet: 'RCB' },
      { t0: B.out, t1: 2.3, from: ground(from.cb, 0.5, from.cm), to: ground(from.cm, 0.4, from.cb) },
      { t0: 2.3, t1: B.mid, feet: 'CM' },
      { t0: B.mid, t1: 4.3, from: ground(from.cm2, 0.5, from.am), to: ground(from.am, 0.4, from.cm2) },
      { t0: 4.3, t1: B.wide, feet: 'AM' },
      { t0: B.wide, t1: 6.3, from: ground(from.am2, 0.5, from.wing), to: ground(from.wing, 0.4, from.am2) },
      { t0: 6.3, t1: B.cross, feet: 'RW' },
      {
        t0: B.cross,
        t1: B.shot,
        from: ground(from.wing2, 0.5, from.nine),
        to: [from.nine[0] + 0.5, 0.45, from.nine[1] + 0.1],
        apex: 3.1,
      },
      shot,
      { t0: B.goal, t1: B.end, flight: net.ball },
    ],
    /** The nets of the goal the Kangs attack at moment `t` of the move (./net.js dentGoal); null before the goal. */
    netAt: t => (t >= B.goal ? net.dents(t - B.goal) : null),
  };
}
/** The pitch's half sizes, in metres: the play's bounds. */
export const BOUNDS = Object.freeze([PITCH.long / 2, PITCH.wide / 2]);
