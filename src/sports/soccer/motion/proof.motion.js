// Soccer's proof scenes for the motion core: each kind of touch on a bare field, both feet, so the checker holds
// them (tests/sportMotionScenes.test.js, npm run sport:qa) and the sheets and films are taken of them
// (npm run sport:sheet, sport:video). No page of the game shows them.
import { GRASS, GRAVITY, compileScene, flightApex, flightOver, flightTo } from '../../motion/index.js';
import { REACTIONS } from '../../motion/react.js';
import { DEFEND } from './defend.js';
import { KEEPER } from './keeper.js';
import { SOCCER_KINDS } from './kinds.js';

const CATALOGUE = {
  kinds: { ...SOCCER_KINDS, ...KEEPER.kinds, ...DEFEND.kinds },
  reactions: { ...REACTIONS, ...KEEPER.reactions, ...DEFEND.reactions },
  acts: { ...KEEPER.acts, ...DEFEND.acts },
};
const scene = (script, more = {}) => ({
  sport: 'soccer',
  perf: compileScene({ sport: 'soccer', ...script }, CATALOGUE),
  focus: 'runner',
  ...more,
});
const still = (id, at, face, more = {}) => ({
  id,
  team: 'kangs',
  number: id === 'runner' ? 9 : 4,
  path: [{ t: 0, at, face }],
  ...more,
});
const BACK = Math.PI;
// A ball let go as the scene begins so that it bounces once and is rising through `at` at moment `t`, `rise` seconds
// after the bounce, coming up the field at `speed` after it: { at, v } for a script's ball.
function bouncingTo(at, t, rise, speed) {
  const R = 0.11,
    up = (at[1] - R) / rise + (GRAVITY * rise) / 2, // off the grass
    fall = t - rise, // seconds from the scene's start to the bounce
    into = [0, -up / GRASS.bounce, speed / GRASS.grip], // as it meets the grass
    v = [0, into[1] + GRAVITY * fall, into[2]],
    spot = [at[0], R, at[2] - speed * rise];
  return { at: [spot[0], spot[1] - v[1] * fall + (GRAVITY * fall * fall) / 2, spot[2] - v[2] * fall], v };
}

// A whole pitch of players for seven seconds: two of them pass the ball between them and play it on, the others run,
// jog, shuffle and back off on their own ways, and each keeper stands his line. Not a move anyone would play: a
// scene the size of the match preview's, for what a full cast costs to compile and to sample
// (tests/sportMotionPerf.test.js) and for the stage's own cast run on a compiled play (tests/sportMotionStage.test.js).
function crowdedPitch() {
  const SECONDS = 7,
    // [x, z, metres a second up the field, metres across by the end, gait]
    kangs = [
      [-14, -6, 4.2, 3],
      [-22, 2, 5.6, -2],
      [12, -4, 3.1, 4],
      [20, 4, 6.4, -3],
      [-9, -22, 2.8, 2],
      [9, -24, 3.4, -2],
      [-24, -18, 4.8, 1],
      [24, -16, 5.2, -1],
    ],
    others = [
      [-12, 24, -3.0, 2],
      [14, 26, -3.6, -3],
      [-20, 16, -4.4, 4],
      [22, 18, -2.8, -2],
      [-6, 30, 3.2, 0, 'backpedal'],
      [7, 33, 3.0, 0, 'backpedal'],
      [0, 22, 2.9, 0, 'backpedal'],
      [-16, 36, 2.2, 0, 'shuffle'],
      [17, 38, -2.2, 0, 'shuffle'],
      [3, 40, 2.1, 0, 'shuffle'],
    ],
    onHisWay = (team, first) => (row, i) => {
      const [x, z, v, across, gait] = row,
        // a shuffle goes across the field, facing up or down it; the rest go up or down it
        sideways = gait === 'shuffle',
        way = sideways ? [v, 0] : [across / SECONDS, v],
        speed = Math.hypot(...way),
        on = seconds => [x + way[0] * seconds, z + way[1] * seconds],
        from = {
          t: 0,
          at: [x, z],
          v: speed,
          ...(gait ? { gait } : null),
          ...(sideways ? { face: BACK } : null),
        };
      return {
        id: `${team[0]}${first + i}`,
        team,
        number: first + i,
        // a runner runs on through the end of the scene; a man backing off or shuffling comes to a stand in it
        path: gait
          ? [from, { t: 5.2, at: on(5.2), v: speed }, { t: 6.2, at: on(5.7) }, { t: SECONDS, at: on(5.7) }]
          : [from, { t: SECONDS, at: on(SECONDS), v: speed }],
      };
    };
  return scene(
    {
      duration: SECONDS,
      actors: [
        // the two who have the ball (core.touch.passInside's two, a pitch round them)
        still('runner', [0, 0], 0),
        still('mate', [0.3, 12], BACK),
        ...kangs.map(onHisWay('kangs', 12)),
        still('keeper', [0, -48], 0, { number: 1, keeper: true, acts: [{ t: 0, do: 'set' }] }),
        ...others.map(onHisWay('opponent', 2)),
        still('theirKeeper', [0, 48], BACK, {
          team: 'opponent',
          number: 1,
          keeper: true,
          acts: [{ t: 0, do: 'set' }],
        }),
      ],
      touches: [
        { t: 1.0, who: 'runner', kind: 'pass.inside', side: 'r' },
        { t: 2.2, who: 'mate', kind: 'trap.inside', side: 'r', to: [0.14, 11.5], speed: 1.3 },
        { t: 3.0, who: 'mate', kind: 'pass.inside', side: 'l' },
        { t: 4.2, who: 'runner', kind: 'trap.inside', side: 'l', to: [-0.32, 0.6], speed: 1.2 },
        { t: 5.0, who: 'runner', kind: 'pass.inside', side: 'r', to: [3, 30], speed: 14 },
      ],
    },
    { focus: 'runner' },
  );
}

export const scenes = {
  'core.play.crowd': crowdedPitch,
  // a side-foot pass, a cushioned first touch and the pass back, with the right foot and then the left
  'core.touch.passInside': () =>
    scene({
      duration: 7.2,
      actors: [still('runner', [0, 0], 0), still('mate', [0.3, 12], BACK)],
      touches: [
        { t: 1.0, who: 'runner', kind: 'pass.inside', side: 'r' },
        // (each first touch is taken across his body, so the other foot has it for the pass)
        { t: 2.2, who: 'mate', kind: 'trap.inside', side: 'r', to: [0.14, 11.5], speed: 1.3 },
        { t: 3.0, who: 'mate', kind: 'pass.inside', side: 'l' },
        { t: 4.2, who: 'runner', kind: 'trap.inside', side: 'l', to: [-0.32, 0.6], speed: 1.2 },
        { t: 5.0, who: 'runner', kind: 'pass.inside', side: 'r' },
        // (and the last pass is taken too: a ball nobody takes rolls on through the man it was sent to)
        { t: 6.2, who: 'mate', kind: 'trap.inside', side: 'r', to: [0.14, 11.5], speed: 1.3 },
      ],
    }),
  // the sole on top of the ball: dragged back, then across, the ball under the sole all the way
  'core.touch.soleDrag': () =>
    scene({
      duration: 4.6,
      actors: [still('runner', [0, 0], 0)],
      touches: [
        // (each drag lets the ball go slowly, the way it was dragged: a quarter of a metre back leaves it a foot's
        // length in front of his toes, not under them)
        { t: 1.0, who: 'runner', kind: 'sole.dragBack', side: 'r', path: [[0, -0.24]], speed: 0.2 },
        { t: 2.2, who: 'runner', kind: 'sole.drag', side: 'l', path: [[0.45, 0.02]], speed: 0.3, facing: 0 },
        { t: 3.5, who: 'runner', kind: 'sole.dragBack', side: 'l', path: [[0, -0.24]], speed: 0.2 },
      ],
    }),
  // a dribble at a run: a touch by the swinging foot every third step, the ball slowing between and caught up
  'core.touch.dribble': () =>
    scene({
      duration: 4.2,
      actors: [
        {
          id: 'runner',
          team: 'kangs',
          number: 10,
          path: [
            { t: 0, at: [0, 0], v: 4, gait: 'dribble' },
            { t: 4.2, at: [0, 16.8], v: 4 },
          ],
        },
      ],
      touches: [{ t: [0.25, 4.0], who: 'runner', kind: 'dribble', every: 3, with: 'alt' }],
    }),
  // keeping it up: laces, right and left, the ball riding the boot for a moment each time
  'core.touch.juggle': () => {
    // each touch sends the ball up to a height and it comes down on the other foot: the times are the flights' own
    const feet = [
        ['r', [-0.12, 0.28, 0.36]],
        ['l', [0.12, 0.28, 0.36]],
        ['r', [-0.12, 0.28, 0.36]],
        ['l', [0.12, 0.28, 0.36]],
      ],
      tops = [1.25, 1.4, 1.15],
      first = flightTo([-0.12, 1.2, 0.36], feet[0][1], 0.44),
      touches = [];
    let t = 0.44;
    feet.forEach(([side, at], i) => {
      const next = feet[i + 1];
      touches.push(
        next
          ? { t, who: 'runner', kind: 'juggle.laces', side, at, apex: tops[i] }
          : { t, who: 'runner', kind: 'juggle.laces', side, at, to: [0, 0.11, 1.3], apex: 0.8 },
      );
      if (next) t += SOCCER_KINDS['juggle.laces'].span + flightApex(at, next[1], tops[i]).T;
    });
    return scene({
      duration: t + 1.4,
      actors: [still('runner', [0, 0], 0)],
      ball: { at: [-0.12, 1.2, 0.36], v: first.v0 },
      touches,
    });
  },
  // the chapeau's two touches: a bouncing ball lifted with the left over where a man would stand, run round, and
  // volleyed with the right before it lands
  'core.touch.liftVolley': () => {
    const man = [0, 1.3], // where the defender stands
      lift = [0.02, 0.34, -0.1], // the ball as the left foot gets under it: rising off its bounce
      down = [0.3, 0.62, 3.9], // and where the right foot meets it, beyond him
      over = flightOver(lift, down, { over: man, clear: 2.35 }),
      tLift = 0.62,
      tVolley = tLift + 0.01 + over.T;
    return scene({
      duration: tVolley + 1.6,
      actors: [
        {
          id: 'runner',
          team: 'kangs',
          number: 10,
          path: [
            { t: 0, at: [0.14, -2.3], v: 3.2 },
            { t: tLift, at: [0.14, -0.535], v: 2.6 },
            { t: tLift + 0.66, at: [1.0, 1.25], v: 3.4 },
            { t: tVolley, at: [0.46, 3.47], v: 3.4, face: 0 },
            { t: tVolley + 0.8, at: [0.4, 5.9] },
            { t: tVolley + 1.6, at: [0.4, 7.0] },
          ],
        },
        still('mate', man, BACK, { team: 'opponent' }),
      ],
      ball: bouncingTo(lift, tLift, 0.11, 1.7),
      touches: [
        {
          id: 'lift',
          t: tLift,
          who: 'runner',
          kind: 'lift.laces',
          side: 'l',
          to: down,
          over: { over: man, clear: 2.35 },
        },
        {
          id: 'volley',
          t: tVolley,
          who: 'runner',
          kind: 'volley.laces',
          side: 'r',
          to: [0.2, 0.9, 16],
          speed: 19,
        },
      ],
      marks: { beat: 'lift' },
    });
  },
  // a keeper's dive, to his left and to his right: a power step, the push, the flight, and the landing on the thigh,
  // the hip and the forearm
  'core.react.keeperDiveLeft': () =>
    scene({
      duration: 3,
      actors: [
        still('runner', [0, 0], 0, {
          keeper: true,
          acts: [{ t: 0, do: 'keeper' }],
          reacts: [{ t: 1, kind: 'keeperDive' }],
        }),
      ],
      ball: { at: [6, 0.11, 8] },
      touches: [],
    }),
  'core.react.keeperDiveRight': () =>
    scene({
      duration: 3,
      actors: [
        still('runner', [0, 0], 0, {
          keeper: true,
          acts: [{ t: 0, do: 'keeper' }],
          reacts: [{ t: 1, kind: 'keeperDive', mirror: true }],
        }),
      ],
      ball: { at: [6, 0.11, 8] },
      touches: [],
    }),
  // a shot along the grass to the keeper's left: he dives and gets a palm to it at full stretch, as he comes down,
  // and turns it back out into the field, away from him (the palm of an arm laid out along the turf faces up the
  // field: that is the way it can send a ball)
  'core.keeper.diveSave': () =>
    scene({
      duration: 3.2,
      actors: [
        still('runner', [0, 0], 0, {
          keeper: true,
          acts: [{ t: 0, do: 'set' }],
          reacts: [{ t: 1.2, kind: 'dive.low' }],
        }),
      ],
      ball: { at: [3.03, 0.11, 12.21], v: [-0.53, 0, -9.58] },
      touches: [{ t: 1.56, who: 'runner', kind: 'save.palm', side: 'l', to: [1.9, 0.11, 2.2], speed: 4 }],
    }),
  // a shot straight at him, chest high: caught in the W and hugged
  'core.keeper.catch': () =>
    scene({
      duration: 3,
      actors: [still('runner', [0, 0], 0, { keeper: true, acts: [{ t: 0, do: 'set' }] })],
      ball: { at: [0, 1, 14], v: [0, 5.245, -13.6] },
      touches: [{ t: 1.0, who: 'runner', kind: 'save.catch', side: 'r' }],
    }),
  // for the top corner, beaten; and a ball close to him, smothered
  'core.keeper.diveHigh': () =>
    scene({
      duration: 3.2,
      actors: [
        still('runner', [0, 0], 0, {
          keeper: true,
          acts: [{ t: 0, do: 'set' }],
          reacts: [{ t: 1, kind: 'dive.high', mirror: true }],
        }),
      ],
      ball: { at: [6, 0.11, 8] },
      touches: [],
    }),
  'core.keeper.collapse': () =>
    scene({
      duration: 2.6,
      actors: [
        still('runner', [0, 0], 0, {
          keeper: true,
          acts: [{ t: 0, do: 'set' }],
          reacts: [{ t: 0.8, kind: 'collapse' }],
        }),
      ],
      ball: { at: [6, 0.11, 8] },
      touches: [],
    }),
  // a defender jockeying, poking the ball away with his front foot; beaten, he turns late
  'core.defend.stab': () =>
    scene({
      duration: 3.4,
      actors: [
        still('runner', [0, 0], 0, {
          acts: [{ t: 0, do: 'jockey' }],
          reacts: [{ t: 2.1, kind: 'turn.late' }],
        }),
      ],
      ball: { at: [-0.12, 0.11, 0.62] },
      touches: [{ t: 1.2, who: 'runner', kind: 'stab', side: 'r', to: [1.5, 0.11, 4.5], speed: 6 }],
    }),
  // he goes to ground to block: onto his hip, the far leg out, a slide
  'core.defend.slide': () =>
    scene({
      duration: 3,
      actors: [
        {
          id: 'runner',
          team: 'opponent',
          number: 5,
          path: [
            { t: 0, at: [0, 0], v: 5 },
            { t: 1, at: [0, 5], v: 5 },
          ],
          reacts: [{ t: 1, kind: 'block.slide' }],
        },
      ],
      ball: { at: [6, 0.11, 8] },
      touches: [],
    }),
  'core.react.fallSide': () =>
    scene({
      duration: 2.4,
      actors: [still('runner', [0, 0], 0, { reacts: [{ t: 0.5, kind: 'fallSide' }] })],
      ball: { at: [6, 0.11, 8] },
      touches: [],
    }),
  // a shot off the run: three steps in, the plant beside the ball, the laces through its middle
  'core.touch.shot': () =>
    scene({
      duration: 3.4,
      actors: [
        {
          id: 'runner',
          team: 'kangs',
          number: 9,
          path: [
            { t: 0, at: [1.9, -5.2], v: 2.6 },
            { t: 1.45, at: [0.14, -0.34], v: 3.6 },
            { t: 2.2, at: [-0.3, 1.5] },
            { t: 3.4, at: [-0.5, 2.3] },
          ],
        },
      ],
      ball: { at: [0, 0.11, 0] },
      touches: [{ t: 1.45, who: 'runner', kind: 'shot.instep', side: 'r', to: [0.4, 0.9, 20], speed: 26 }],
    }),
};
