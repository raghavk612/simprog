// Football's body contacts: hands laid on another man (../../motion/hands.js). A blocker's hands are on his
// rusher's chest plate; a stiff arm's heel of the hand is on the tackler's chest plate or the top of his shoulder
// pad, never on his facemask (taking hold of the mask is a foul, and it is not where a runner is taught to put it).
// What the man who is hit then does is a reaction (../../motion/react.js).

/** Football's contact kinds, by name. */
export const CONTACT = Object.freeze({
  // locked up: both hands inside on the chest plate, elbows in
  'block.hands': {
    surface: 'palm',
    mode: 'none',
    hands: 2,
    target: 'chestPlate',
    apart: 0.1,
    rise: 0.14,
    fall: 0.2,
  },
  // the stiff arm: the arm cocks, then punches to a locked elbow, the heel of the hand on the pad, and presses
  stiffArm: {
    surface: 'palm',
    mode: 'none',
    hands: 1,
    target: 'chestPlate',
    rise: 0.16,
    fall: 0.2,
    // the arm stops swinging and cocks: elbow bent, hand at chest height ahead of the shoulder, palm forward
    keys: [
      { at: -0.5, rArm: { swing: 0.5, out: 0.2, elbow: 1.5 } },
      { at: -0.14, rArm: { swing: 0.95, out: 0.28, elbow: 1.6, roll: 0.6 }, twist: -0.2, lean: 0.14 },
      { at: 0, twist: -0.12, lean: 0.12 },
      { at: 0.35, twist: -0.05, lean: 0.1 },
    ],
  },
  'stiffArm.pad': {
    surface: 'palm',
    mode: 'none',
    hands: 1,
    target: 'shoulderPad',
    rise: 0.16,
    fall: 0.2,
    keys: [
      { at: -0.5, rArm: { swing: 0.5, out: 0.2, elbow: 1.5 } },
      { at: -0.14, rArm: { swing: 0.95, out: 0.28, elbow: 1.6, roll: 0.6 }, twist: -0.2, lean: 0.14 },
      { at: 0, twist: -0.12, lean: 0.12 },
      { at: 0.35, twist: -0.05, lean: 0.1 },
    ],
  },
  // a form tackle's wrap: both hands round the back of the carrier's hips
  'tackle.form': {
    surface: 'palm',
    mode: 'none',
    hands: 2,
    target: 'back',
    apart: 0.16,
    rise: 0.12,
    fall: 0.3,
  },
  // a diving tackle's reach: both hands at his thighs
  'tackle.dive': { surface: 'palm', mode: 'none', hands: 2, target: 'thigh', rise: 0.14, fall: 0.2 },
});
