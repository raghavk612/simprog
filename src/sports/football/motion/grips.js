// Where a football sits when it is held, and what the arms do about it. Each grip is a place and a turn on a bone
// (the forearm, whose hand goes with it; or the chest), the holding arm's own angles, and where the second hand
// sits on the ball (../../motion/grip.js says how they are read). Written for the right arm: the left is its mirror
// image. What a grip has to be is the football reference's (docs/sport-motion/README.md); the numbers are found on
// the modelled athlete's own skin by scripts/sport-grips.mjs (`--fit tuck`, `--fit chest`: the arm, the ball's place
// and its tilt searched together), and tests/sportMotionGrip.test.js measures every one again: the ball on the
// chest and along the forearm, the back point closed in the elbow, the hand over the nose, nothing of it inside him.
// The model's forearm and hand are one piece 38 cm from elbow to palm and the ball is 29 cm long, so a tucked ball
// sits a hand's length up the forearm from the elbow: that is what puts the palm on its nose.
//
// In a forearm's own frame the elbow is the origin, the hand is 0.34 m down its own y, and for the right arm x
// points across the body to his left. In the chest's, y is up from the base of the spine and z is ahead.
const QUARTER = Math.PI / 2;

/** Football's grips, by name. */
export const GRIPS = Object.freeze({
  // high and tight: along the forearm, the back point in the crook of the elbow, the nose up under the fingers, the
  // inside of the ball on the ribs
  tuck: {
    bone: 'fore',
    at: [0.108, -0.264, -0.018],
    turn: [QUARTER + 0.033, -0.041, 0],
    arm: { swing: 0.151, out: 0.381, elbow: 2.099, twist: 0.069, roll: -0.73 },
  },
  // into contact: the same, with the other hand over the nose
  cover: {
    bone: 'fore',
    at: [0.108, -0.264, -0.018],
    turn: [QUARTER + 0.033, -0.041, 0],
    arm: { swing: 0.151, out: 0.381, elbow: 2.099, twist: 0.069, roll: -0.73 },
    other: [0.25, 0.35, 0.9],
  },
  // in two hands at the chest: a quarterback's set, a catch brought in
  chest: {
    bone: 'chest',
    at: [0, 0.3, 0.285],
    turn: [-0.9, 0.05, 0],
    palms: { hold: [-1, -0.709, 0.037], other: [1, -0.709, 0.037] },
  },
  // in the throwing hand: the long axis along the fingers, a little air under the palm
  throw: {
    bone: 'fore',
    at: [0.134, -0.43, 0],
    turn: [QUARTER, -0.1, 0],
  },
  // one hand, the fingers round the nose
  oneHand: {
    bone: 'fore',
    at: [0.115, -0.4, 0],
    turn: [QUARTER, 0, 0],
  },
  // a handoff's pocket: at the belly, the near forearm over it and the far one under
  handoff: {
    bone: 'chest',
    at: [0, 0.13, 0.26],
    turn: [0, 0.6, 0],
    palms: { hold: [-1, -0.9, 0.6], other: [1, -0.9, 0.6] },
  },
  // a holder's: the point on the spot, a finger on its top
  holder: {
    bone: 'fore',
    at: [0.06, -0.5, 0],
    turn: [0.03, 0, 0],
  },
  // a punter's: out over the kicking leg at the waist, nose a little down
  punt: {
    bone: 'chest',
    at: [-0.12, 0.08, 0.42],
    turn: [0.14, 0, 0],
    palms: { hold: [-0.9, -0.3, -0.3], other: [0.85, -0.3, 0.4] },
  },
});
