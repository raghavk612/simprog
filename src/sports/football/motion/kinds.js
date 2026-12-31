// Football's touches by the hands: the snap, the throw, every kind of catch, and the ball brought in, tucked,
// covered and moved to the other arm (../../motion/hands.js and grip.js say what the fields mean; each is written for
// a right-hander and seen in a mirror for the left). The figures are the football reference's
// (docs/sport-motion/README.md): the ball by the ear with the elbow at shoulder height, the hips leading the
// shoulders, the release ahead of the head at about 2.05 m, thumb down after; late hands at a catch, a give of 10 to
// 20 cm, at the chest by a quarter of a second and tucked by four tenths.

// Where a caught ball is brought: onto his chest, at the very place the chest grip then holds it (./grips.js `chest`,
// fitted on the model's own pads; written here from the feet of a man standing upright, as `bring` is).
const ON_CHEST = [0, 1.298, 0.285];
// A catch's hands: where the ball is met from his hips, how far round its back the palms sit, how far they give.
const grab = o => ({
  surface: 'palm',
  mode: 'catch',
  hands: 2,
  k: 1,
  rise: 0.3,
  give: 0.15,
  keep: 0.25,
  spread: 0.95,
  bring: ON_CHEST,
  ...o,
});

/** Football's kinds, by name. */
export const FOOTBALL_KINDS = Object.freeze({
  // the overhand throw: `reach` is where the hand is from the base of his spine at each moment (the arm is put
  // there), the trunk and the front arm are written
  'throw.overhand': {
    surface: 'palm',
    mode: 'release',
    grip: 'throw',
    // the ball goes into the throwing hand as that hand first moves off (the clip's own start), and settles into its
    // grip on the way up to the ear: the hand never leaves it
    draw: -0.64,
    drawEase: 0.36,
    // (about where the ball then is from his feet, to plan its flight by; it leaves from the hand itself)
    meet: [-0.3, 1.92, 0.68],
    rise: 0.22,
    fall: 0.3,
    reach: [
      { at: -0.42, hand: [-0.16, 0.32, 0.3], pole: [-0.6, -0.7, -0.2] }, // at the chest, where both hands have it
      // out round the front of the shoulder (the ball is in the palm, on the head's side of the hand: a hand that
      // went straight up from the chest would take it through the shoulder pad)
      { at: -0.34, hand: [-0.33, 0.47, 0.2], pole: [-0.9, -0.5, -0.2] },
      // up and back by the ear: a helmet and a ball's breadth out from the middle of his head
      { at: -0.25, hand: [-0.42, 0.68, 0.0], pole: [-1, -0.1, -0.4] },
      { at: -0.12, hand: [-0.45, 0.66, -0.2], pole: [-1, 0.05, -0.3] }, // laid back, the elbow leading
      // let go up and out from the shoulder, the arm nearly square to the throw: a hand out in front of him on a
      // straight arm would have to go out along the arm as fast as the ball leaves, which no arm does (it went at
      // 10 m/s where the ball left at 14); the trunk's turn and lean put this ahead of his head
      { at: 0, hand: [-0.48, 1.02, 0.16], pole: [-0.8, -0.3, -0.5] },
      { at: 0.16, hand: [0.02, 0.5, 0.52], pole: [-0.7, -0.5, -0.3] }, // through
      { at: 0.34, hand: [0.2, 0.02, 0.3], pole: [-0.6, -0.6, -0.4] }, // to the other hip, thumb down
    ],
    keys: [
      {
        at: -0.42,
        lean: 0.04,
        twist: -0.5,
        headTurn: 0.45,
        pelvis: { yaw: -0.35 },
        lArm: { swing: 0.9, out: 0.15, elbow: 1.7 },
      },
      {
        at: -0.27,
        lean: -0.04,
        twist: -0.62,
        headTurn: 0.55,
        pelvis: { yaw: -0.42 },
        lArm: { swing: 1.3, out: 0.3, elbow: 0.35 },
      },
      {
        at: -0.12,
        lean: -0.02,
        twist: -0.6,
        headTurn: 0.5,
        pelvis: { yaw: -0.05 },
        lArm: { swing: 1.15, out: 0.25, elbow: 0.7 },
      },
      {
        at: 0,
        lean: 0.18,
        twist: 0.3,
        headTurn: -0.1,
        pelvis: { yaw: 0.18 },
        lArm: { swing: 0.45, out: 0.2, elbow: 1.5 },
      },
      {
        at: 0.16,
        lean: 0.3,
        twist: 0.5,
        headTurn: -0.2,
        pelvis: { yaw: 0.26 },
        lArm: { swing: 0.1, out: 0.18, elbow: 1.4 },
      },
      {
        at: 0.34,
        lean: 0.34,
        twist: 0.55,
        headTurn: -0.15,
        pelvis: { yaw: 0.28 },
        lArm: { swing: 0.0, out: 0.16, elbow: 1.2 },
      },
    ],
  },
  // the shotgun snap: the centre's hand on the ball on the turf until it goes, then through between his legs
  'snap.shotgun': {
    surface: 'palm',
    mode: 'release',
    grounded: true,
    spin: 'spiral',
    rise: 0.25,
    fall: 0.2,
    rates: { swing: -5, elbow: 0 },
    reach: [
      { at: -0.3, hand: 'ball', pole: [-0.5, 0.2, -0.8] },
      { at: 0, hand: 'ball', pole: [-0.5, 0.2, -0.8] },
      { at: 0.14, hand: [-0.1, -0.12, -0.34], pole: [-0.6, 0.3, -0.7] },
      { at: 0.3, hand: [-0.16, 0.05, 0.18], pole: [-0.6, -0.5, -0.4] },
    ],
    keys: [
      { at: -0.3, head: -0.6 },
      { at: 0, head: -0.6 },
      { at: 0.3, head: -0.3 },
    ],
  },
  // a snap taken: hands at the belt as a target, the ball taken with the hands at the chest
  'catch.snap': grab({ meet: [0, 1.12, 0.34], rise: 0.22, give: 0.1, spread: 1.05 }),
  // waist to face: thumbs and forefingers together behind the ball, out in front of the facemask
  'catch.diamond': grab({ meet: [0, 1.42, 0.42] }),
  // over the shoulder, in stride: little fingers together, palms up under it
  // (out past the shoulder the ball comes over, and well ahead of him: a ball from behind that was met on his
  // middle line would have come through his helmet to get there)
  'catch.basket': grab({ meet: [-0.28, 1.4, 0.42], lift: -0.75, spread: 0.6 }),
  // below the waist: palms up, knees bent to get the eyes down
  'catch.pinkies': grab({
    meet: [0, 0.82, 0.4],
    lift: -0.7,
    spread: 0.6,
    keys: [
      { at: -0.2, lean: 0.3, head: 0.3, pelvis: { drop: 0.12 } },
      { at: 0, lean: 0.36, head: 0.35, pelvis: { drop: 0.16 } },
      { at: 0.3, lean: 0.12, head: 0, pelvis: { drop: 0.03 } },
    ],
  }),
  // at the top of his reach, both hands
  'catch.highPoint': grab({
    meet: [0, 2.12, 0.2],
    spread: 1.1,
    keep: 0.34,
    keys: [
      { at: -0.2, lean: -0.08, head: -0.5 },
      { at: 0, lean: -0.1, head: -0.55 },
      { at: 0.34, lean: 0.08, head: 0 },
    ],
  }),
  // one hand: the fingers round the nose, then pulled down and in
  'catch.oneHand': grab({
    hands: 1,
    meet: [-0.34, 2.02, 0.18],
    rise: 0.26,
    keep: 0.34,
    spread: 0.2,
    keys: [
      { at: -0.2, lean: -0.06, tilt: 0.16, head: -0.45 },
      { at: 0, lean: -0.08, tilt: 0.2, head: -0.5 },
      { at: 0.34, lean: 0.06, tilt: 0, head: 0 },
    ],
  }),
  // the ball brought to the chest in both hands
  secure: { surface: 'palm', mode: 'regrip', grip: 'chest', ease: 0.15, meet: [0, 1.27, 0.24] },
  // into the arm, high and tight
  tuck: { surface: 'palm', mode: 'regrip', grip: 'tuck', ease: 0.16, meet: [-0.16, 1.2, 0.12] },
  // the other hand over it, shoulders down: into contact
  cover: {
    surface: 'palm',
    mode: 'regrip',
    grip: 'cover',
    ease: 0.12,
    meet: [-0.16, 1.2, 0.12],
    rise: 0.14,
    fall: 0.24,
    keys: [
      { at: 0, lean: 0.12, head: 0.12 },
      { at: 0.3, lean: 0.2, head: 0.18 },
    ],
  },
  // across the front of the chest into the other arm, on a straight stride
  switch: { surface: 'palm', mode: 'regrip', grip: 'tuck', ease: 0.34, clear: 0.12, meet: [0.16, 1.2, 0.12] },
  // in hand from the start (a carrier who has it as the scene begins)
  hold: { surface: 'palm', mode: 'hold', grip: 'tuck' },
});
