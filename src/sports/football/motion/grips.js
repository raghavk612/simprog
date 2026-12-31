// Where a football sits when it is held, and what the arms do about it. Each grip is a place and a turn on a bone
// (the forearm, whose hand goes with it; or the chest), the holding arm's own angles, and where the second hand
// sits on the ball (../../motion/grip.js says how they are read). Written for the right arm: the left is its mirror
// image. The figures are the football reference's (docs/sport-motion/README.md), fitted on the modelled athlete:
// tests/sportMotionGrip.test.js measures every one again (the ball against the ribs, along the forearm, the nose up,
// nothing of it inside him).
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
    at: [0.118, -0.172, 0.012],
    turn: [QUARTER, -0.26, 0],
    arm: { swing: 0.2, out: 0.06, elbow: 2.0, twist: -0.45, roll: 0.3 },
  },
  // into contact: the same, with the other hand over the nose
  cover: {
    bone: 'fore',
    at: [0.118, -0.172, 0.012],
    turn: [QUARTER, -0.26, 0],
    arm: { swing: 0.2, out: 0.06, elbow: 2.0, twist: -0.45, roll: 0.3 },
    other: [0.25, 0.35, 0.9],
  },
  // in two hands at the chest: a quarterback's set, a catch brought in
  chest: {
    bone: 'chest',
    at: [0, 0.33, 0.245],
    turn: [-0.42, 0.25, 0],
    palms: { hold: [-0.92, -0.1, -0.38], other: [0.92, -0.1, -0.38] },
  },
  // in the throwing hand: the long axis along the fingers, a little air under the palm
  throw: {
    bone: 'fore',
    at: [0.122, -0.43, 0],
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
    at: [0, 0.1, 0.22],
    turn: [0, QUARTER, 0],
    palms: { hold: [0, 0.95, -0.3], other: [0, -0.95, -0.3] },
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
