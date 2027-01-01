// Soccer's touches: how the body meets the ball for each kind of pass, shot, trap, drag and dribble touch. Each is
// written once for the right foot (../../motion/touch.js says what the fields mean and sees it in a mirror for the
// left). The figures are the soccer reference's and the kicking studies it cites (docs/sport-motion/README.md):
// the plant foot 5 to 10 cm behind and 5 to 28 cm beside the ball, landing 0.13 s before; the kicking hip back up to
// 29 degrees and the knee folded 100 to 115 at the backswing; the thigh first, then the shank; the trunk 10 to 16
// degrees to the other side; the pelvis turning 30 to 36 degrees through the kick; the leg following through.
//
// A strike's keys: gather (-0.24), backswing (-0.10), contact (0), follow (+0.13); the clip then lets the leg go,
// and it comes down as his next step. The kicking leg's numbers are from its contact pose (which is solved on the
// ball); everything else is what it says.

// The balance arm out and forward on the standing side, the other back, as the leg goes back; then they change.
const ARMS = {
  back: { lArm: { swing: 0.55, out: 0.85, elbow: 0.45 }, rArm: { swing: -0.55, out: 0.4, elbow: 0.6 } },
  hit: { lArm: { swing: 0.2, out: 0.95, elbow: 0.4 }, rArm: { swing: -0.3, out: 0.45, elbow: 0.55 } },
  through: { lArm: { swing: -0.4, out: 0.7, elbow: 0.5 }, rArm: { swing: 0.45, out: 0.4, elbow: 0.7 } },
};
const scaled = (arms, k) =>
  Object.fromEntries(
    Object.entries(arms).map(([arm, a]) => [
      arm,
      { swing: a.swing * k, out: 0.15 + (a.out - 0.15) * k, elbow: a.elbow },
    ]),
  );
/**
 * A strike's keys from its sizes: `back` and `through` are the kicking leg's hip and knee at the backswing and the
 * follow-through (from its contact pose); `lean` the spine at backswing, contact and follow; `tilt` the lean to the
 * standing side at contact; `turn` the pelvis' turn back and through; `drop` how far the hips come down over the
 * standing leg; `arms` how big the arms are.
 */
const strikeKeys = ({
  back,
  through,
  lean = [0.1, 0.12, 0.02],
  tilt = -0.2,
  turn = [-0.3, 0.3],
  drop = 0.04,
  arms = 1,
  eyes = 0.45,
}) => [
  {
    at: -0.24,
    pelvis: { yaw: turn[0] * 0.4, drop: drop * 0.3 },
    lean: lean[0] * 0.6,
    head: eyes * 0.6,
    ...scaled(ARMS.back, arms * 0.6),
  },
  {
    at: -0.1,
    rLeg: { hip: -back[0], knee: back[1], out: 0, twist: 0, ankle: 0 },
    pelvis: { yaw: turn[0], drop: drop * 0.8, roll: tilt * 0.3 },
    lean: lean[0],
    tilt: tilt * 0.6,
    twist: -turn[0] * 0.7,
    head: eyes,
    ...scaled(ARMS.back, arms),
  },
  {
    at: 0,
    rLeg: {},
    pelvis: { yaw: turn[0] * 0.15, drop, roll: tilt * 0.45 },
    lean: lean[1],
    tilt,
    twist: 0.05,
    head: eyes,
    ...scaled(ARMS.hit, arms),
  },
  {
    at: 0.13,
    rLeg: { hip: through[0], knee: through[1], out: 0, twist: 0, ankle: 0 },
    pelvis: { yaw: turn[1], drop: drop * 0.5, roll: tilt * 0.2 },
    lean: lean[2],
    tilt: tilt * 0.5,
    twist: -turn[1] * 0.6,
    head: eyes * 0.3,
    ...scaled(ARMS.through, arms),
  },
];
const strike = o => ({
  mode: 'strike',
  rise: 0.16,
  fall: 0.17,
  speedRef: 12,
  ...o,
  keys: strikeKeys(o.body),
});
const BESIDE = { x: 0.2, z: -0.07, yaw: 0.06, lead: 0.13, hold: 0.24 };

/** Soccer's kinds, by name. */
export const SOCCER_KINDS = Object.freeze({
  // the side-foot pass: the arch through the ball's middle, the foot turned out, the knee over the ball
  'pass.inside': strike({
    surface: 'inside',
    k: 1.05,
    meet: [-0.15, null, 0.3],
    toe: [-0.97, 0.06, 0.22],
    plant: { ...BESIDE, x: 0.21 },
    rates: { hip: 7.5, knee: -6 },
    body: {
      back: [0.5, 0.75],
      through: [0.5, -0.25],
      lean: [0.1, 0.14, 0.06],
      tilt: -0.14,
      turn: [-0.18, 0.16],
      arms: 0.6,
    },
  }),
  // the driven pass: laces through the middle, toes down, knee and head over the ball; the foot lands ahead
  'pass.driven': strike({
    surface: 'laces',
    k: 1.25,
    meet: [-0.13, null, 0.33],
    toe: [0.12, -0.7, 0.7],
    plant: BESIDE,
    rates: { hip: 6, knee: -17 },
    speedRef: 20,
    body: {
      back: [0.72, 1.25],
      through: [0.75, -0.4],
      lean: [0.12, 0.16, 0.0],
      tilt: -0.2,
      turn: [-0.32, 0.3],
      arms: 0.9,
    },
  }),
  // the instep shot: the same, all of it bigger, and he lands on the kicking foot
  'shot.instep': strike({
    surface: 'laces',
    k: 1.25,
    meet: [-0.14, null, 0.34],
    toe: [0.14, -0.72, 0.68],
    plant: { ...BESIDE, x: 0.22, z: -0.09 },
    rates: { hip: 8, knee: -24 },
    speedRef: 26,
    body: {
      back: [0.85, 1.45],
      through: [0.95, -0.45],
      lean: [0.14, 0.12, -0.08],
      tilt: -0.24,
      turn: [-0.36, 0.34],
      drop: 0.05,
      arms: 1,
    },
  }),
  // a volley: a ball in the air met with the laces, head and knee over it, no lean back
  'volley.laces': strike({
    surface: 'laces',
    k: 1.2,
    lift: true,
    meet: [-0.16, 0.6, 0.42],
    toe: [0.1, -0.55, 0.83],
    plant: { x: 0.24, z: -0.3, yaw: 0.1, lead: 0.16, hold: 0.24 },
    rates: { hip: 6, knee: -15 },
    speedRef: 20,
    body: {
      back: [0.5, 1.3],
      through: [0.4, -0.5],
      lean: [0.14, 0.2, 0.1],
      tilt: -0.22,
      turn: [-0.3, 0.28],
      drop: 0.03,
      arms: 1,
    },
  }),
  // the lift over a man's head: the top of the foot near the toes under a ball off the grass, ankle locked, a short
  // dab upwards with almost no follow-through
  'lift.laces': strike({
    surface: 'toeTop',
    k: 1.1,
    lift: true,
    meet: [-0.12, 0.34, 0.4],
    toe: [0, 0.18, 0.98],
    plant: { x: 0.22, z: -0.32, yaw: 0, lead: 0.07, hold: 0.2 },
    rates: { hip: 6, knee: 3 },
    speedRef: 7,
    rise: 0.12,
    fall: 0.16,
    body: {
      back: [0.3, 0.55],
      through: [0.2, 0.1],
      lean: [0.02, -0.1, -0.16],
      tilt: -0.1,
      turn: [-0.1, 0.06],
      drop: 0.02,
      arms: 0.8,
      eyes: 0.35,
    },
  }),
  // keeping it up: the ball rides the boot's top by the toes for a moment and is sent up again. It is met well out
  // ahead, on a leg that reaches for it: nearer him the shin and the knee stand in the way it falls and rises
  'juggle.laces': strike({
    surface: 'toeTop',
    mode: 'on',
    k: 1,
    span: 0.04,
    lift: true,
    meet: [-0.12, 0.4, 0.6],
    toe: [0, 0.12, 0.99],
    plant: null,
    feet: 'stand',
    rates: { hip: 4, knee: -3 },
    speedRef: 5,
    body: {
      back: [0.25, 0.45],
      through: [0.12, -0.05],
      lean: [0.02, 0.0, -0.04],
      tilt: -0.12,
      turn: [-0.05, 0.05],
      drop: 0.02,
      arms: 0.7,
      eyes: 0.4,
    },
  }),
  // the cushion: the arch at the ball's middle height, already going back as the ball arrives, so the ball slows on
  // the boot and is left where he wants it next
  'trap.inside': strike({
    surface: 'inside',
    mode: 'cushion',
    k: 1,
    give: 0.16,
    meet: [-0.16, null, 0.3],
    toe: [-0.97, 0.12, 0.2],
    plant: { x: 0.24, z: -0.24, yaw: 0, lead: 0.1, hold: 0.3 },
    rates: { hip: -3, knee: 3 },
    speedRef: 9,
    body: {
      back: [-0.12, 0.1],
      through: [-0.3, 0.25],
      lean: [0.1, 0.12, 0.1],
      tilt: -0.1,
      turn: [0.1, -0.12],
      drop: 0.04,
      arms: 0.5,
    },
  }),
  // a first touch into his run: the same surface, angled to where he goes next
  'firstTouch.inside': strike({
    surface: 'inside',
    mode: 'cushion',
    k: 1,
    give: 0.14,
    meet: [-0.14, null, 0.34],
    toe: [-0.94, 0.1, 0.32],
    plant: { x: 0.22, z: -0.2, yaw: 0.1, lead: 0.1, hold: 0.2 },
    rates: { hip: 2, knee: 1 },
    speedRef: 9,
    body: {
      back: [0.05, 0.2],
      through: [0.2, 0.05],
      lean: [0.1, 0.13, 0.12],
      tilt: -0.1,
      turn: [0.05, 0.12],
      drop: 0.03,
      arms: 0.5,
    },
  }),
  'firstTouch.outside': strike({
    surface: 'outside',
    mode: 'cushion',
    k: 1,
    give: 0.14,
    meet: [-0.2, null, 0.36],
    toe: [0.6, -0.15, 0.78],
    plant: { x: 0.2, z: -0.24, yaw: -0.1, lead: 0.1, hold: 0.2 },
    rates: { hip: 2, knee: 1 },
    speedRef: 9,
    body: {
      back: [0.05, 0.2],
      through: [0.2, 0.05],
      lean: [0.1, 0.13, 0.12],
      tilt: 0.06,
      turn: [0.0, -0.12],
      drop: 0.03,
      arms: 0.5,
    },
  }),
  // the sole on the ball's top front, toes up: it is dead within a hand's width
  'trap.sole': strike({
    surface: 'sole',
    mode: 'cushion',
    k: 1,
    give: 0.08,
    meet: [-0.12, null, 0.34],
    toward: [0, 0.9, 0.44],
    toe: [0, 0.25, 0.97],
    plant: { x: 0.2, z: -0.32, yaw: 0, lead: 0.12, hold: 0.3 },
    rates: { hip: -1, knee: 1 },
    speedRef: 6,
    body: {
      back: [0.1, 0.35],
      through: [-0.05, 0.1],
      lean: [0.08, 0.1, 0.08],
      tilt: -0.12,
      turn: [0, 0],
      drop: 0.03,
      arms: 0.45,
    },
  }),
  // the thigh raised into a dropping ball, and dropped away under it
  'trap.thigh': strike({
    surface: 'thigh',
    mode: 'cushion',
    k: 1,
    give: 0.15,
    lift: true,
    meet: [-0.11, 0.78, 0.34],
    toward: [0, -0.94, -0.34],
    toe: [0, -0.3, 0.95],
    plant: null,
    feet: 'stand',
    rates: { hip: -4, knee: 0 },
    speedRef: 6,
    body: {
      back: [0.35, -0.2],
      through: [-0.45, -0.3],
      lean: [-0.02, -0.06, 0.02],
      tilt: -0.1,
      turn: [0, 0],
      drop: 0.02,
      arms: 0.7,
      eyes: 0.3,
    },
  }),
  // the sole on top of the ball, rolling it: back towards him (a drag back), or along a path the touch gives
  'sole.dragBack': strike({
    surface: 'sole',
    mode: 'drag',
    k: 1,
    span: 0.24,
    meet: [-0.12, null, 0.42],
    toward: [0, 1, 0],
    toe: [0, -0.1, 0.99],
    path: [[0, -0.32]],
    plant: { x: 0.21, z: -0.34, yaw: 0, lead: 0.14, hold: 0.2 },
    rates: { hip: 0, knee: 0 },
    body: {
      back: [-0.1, 0.25],
      through: [0.05, 0.2],
      lean: [0.1, 0.14, 0.12],
      tilt: -0.14,
      turn: [0, 0.05],
      drop: 0.05,
      arms: 0.6,
    },
  }),
  'sole.drag': strike({
    surface: 'sole',
    mode: 'drag',
    k: 1,
    span: 0.22,
    meet: [-0.12, null, 0.36],
    toward: [0, 1, 0],
    toe: [0, -0.1, 0.99],
    path: [[-0.5, 0]],
    plant: { x: 0.22, z: -0.2, yaw: 0, lead: 0.14, hold: 0.18 },
    rates: { hip: 0, knee: 0 },
    body: {
      back: [-0.1, 0.25],
      through: [0.0, 0.15],
      lean: [0.1, 0.14, 0.12],
      tilt: -0.16,
      turn: [0, 0],
      drop: 0.05,
      arms: 0.6,
    },
  }),
  'sole.roll': strike({
    surface: 'sole',
    mode: 'drag',
    k: 1,
    span: 0.3,
    meet: [-0.12, null, 0.3],
    toward: [0, 1, 0],
    toe: [0, -0.08, 0.99],
    path: [[0, 0.22]],
    plant: { x: 0.2, z: -0.26, yaw: 0, lead: 0.16, hold: 0.2 },
    rates: { hip: 0, knee: 0 },
    body: {
      back: [-0.05, 0.2],
      through: [0.1, 0.05],
      lean: [0.08, 0.1, 0.08],
      tilt: -0.14,
      turn: [0, 0],
      drop: 0.04,
      arms: 0.45,
    },
  }),
  // touches in stride, by the foot that is swinging, a moment before it lands
  'dribble.laces': {
    surface: 'laces',
    mode: 'run',
    k: 1,
    toe: [0.1, -0.42, 0.9],
    keys: [
      { at: -0.12, head: 0.3 },
      { at: 0, head: 0.32 },
      { at: 0.2, head: 0 },
    ],
  },
  'dribble.outside': {
    surface: 'outside',
    mode: 'run',
    k: 1,
    toe: [0.5, -0.3, 0.81],
    keys: [
      { at: -0.12, head: 0.28 },
      { at: 0, head: 0.3 },
      { at: 0.2, head: 0 },
    ],
  },
  'dribble.inside': {
    surface: 'inside',
    mode: 'run',
    k: 1,
    toe: [-0.8, -0.1, 0.59],
    keys: [
      { at: -0.12, head: 0.28 },
      { at: 0, head: 0.3 },
      { at: 0.2, head: 0 },
    ],
  },
  'knockOn.laces': {
    surface: 'laces',
    mode: 'run',
    k: 1.1,
    toe: [0.1, -0.42, 0.9],
    keys: [
      { at: -0.12, head: 0.25 },
      { at: 0, head: 0.3 },
      { at: 0.22, head: -0.05 },
    ],
  },
});
