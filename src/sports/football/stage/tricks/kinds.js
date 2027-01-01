// The title reel's own touches and reactions: what only a trick needs, in the motion core's formats (a hand's kind:
// ../../../motion/hands.js; a reaction: ../../../motion/react.js), and the catalogue every trick of football's reel
// is compiled with: the sport's catches, throws and grips, its hands laid on another man, and these. Written for
// the right hand and seen in a mirror for the left, as every kind is.
//
// The references are docs/sport-motion/references/football-moves.md: where the hand goes, in what order a struck
// body moves, and what each move must not look like.
import { REACTIONS } from '../../../motion/index.js';
import { CONTACT } from '../../motion/contact.js';
import { GRIPS } from '../../motion/grips.js';
import { FOOTBALL_KINDS } from '../../motion/kinds.js';

/** The stiff arm as the reel shows it (§1.4 of the reference). */
const STIFF_ARM = {
  // the load: the pads come down and the shoulders turn to the tackler while the arm stops swinging and cocks
  // (elbow about square, the hand ahead of that shoulder at chest height, palm forward, fingers up); the punch: a
  // short one, to a locked elbow, the heel of the hand on the top of his near shoulder pad; the press: the arm
  // stays locked while he drives on, pushing the man away and down; then his eyes are back upfield and the arm
  // goes back to its swing
  'stiffArm.reel': {
    ...CONTACT['stiffArm.pad'],
    rise: 0.11,
    fall: 0.22,
    reach: [1.055, 1.075], // of an arm's easy length: this one locks (../../../motion/hands.js)
    // prettier-ignore
    keys: [
      { at: -0.5, rArm: { swing: 0.5, out: 0.2, elbow: 1.5 }, pelvis: { drop: 0 }, tilt: 0 },
      { at: -0.15, rArm: { swing: 0.95, out: 0.28, elbow: 1.6, roll: 0.6 }, twist: -0.22, lean: 0.14, tilt: 0.05, pelvis: { drop: 0.07 } },
      { at: 0, twist: -0.14, lean: 0.14, tilt: 0.06, pelvis: { drop: 0.06 } },
      { at: 0.35, twist: -0.05, lean: 0.1, tilt: 0.04, pelvis: { drop: 0.02 } },
    ],
  },
};

/** Throws only the reel has. */
const THROWS = {
  // the Hail Mary (§1.8): everything he has. The draw is longer than a throw's and the ball goes further back,
  // behind and below his ear; his back shoulder comes down and his front arm points high; then hips, trunk and
  // arm in that order, over the top, and it leaves his hand going up: his whole trunk comes through under it
  'throw.hailmary': {
    ...FOOTBALL_KINDS['throw.overhand'],
    draw: -0.72,
    drawEase: 0.4,
    meet: [-0.3, 2.02, 0.72],
    rise: 0.24,
    fall: 0.32,
    reach: [
      { at: -0.5, hand: [-0.16, 0.32, 0.3], pole: [-0.6, -0.7, -0.2] }, // at the chest, where both hands have it
      { at: -0.4, hand: [-0.34, 0.46, 0.18], pole: [-0.9, -0.5, -0.2] }, // out round the front of the shoulder
      { at: -0.28, hand: [-0.46, 0.62, -0.06], pole: [-1, -0.1, -0.4] }, // back by the ear
      { at: -0.16, hand: [-0.5, 0.54, -0.3], pole: [-1, 0.05, -0.3] }, // and on back, behind and below it
      { at: -0.07, hand: [-0.48, 0.66, -0.2], pole: [-1, 0.05, -0.35] }, // the elbow leads it up
      // let go high, with the arm not quite straight: a hand at the end of its reach has nowhere left to go, and
      // would be doing half the ball's speed as it left
      { at: 0, hand: [-0.44, 0.98, 0.14], pole: [-0.8, -0.3, -0.5] },
      { at: 0.16, hand: [0.0, 0.62, 0.56], pole: [-0.7, -0.5, -0.3] }, // through
      { at: 0.36, hand: [0.22, 0.04, 0.3], pole: [-0.6, -0.6, -0.4] }, // to the other hip, thumb down
    ],
    // prettier-ignore
    keys: [
      { at: -0.52, lean: 0.02, twist: -0.42, tilt: 0, headTurn: 0.4, head: -0.1, pelvis: { yaw: -0.3 }, lArm: { swing: 0.9, out: 0.15, elbow: 1.6 } },
      { at: -0.3, lean: -0.14, twist: -0.7, tilt: 0.24, headTurn: 0.6, head: -0.3, pelvis: { yaw: -0.45 }, lArm: { swing: 1.9, out: 0.3, elbow: 0.3 } },
      { at: -0.14, lean: -0.18, twist: -0.68, tilt: 0.28, headTurn: 0.55, head: -0.35, pelvis: { yaw: -0.08 }, lArm: { swing: 1.7, out: 0.3, elbow: 0.5 } },
      { at: 0, lean: 0.2, twist: 0.32, tilt: 0.04, headTurn: -0.15, head: -0.3, pelvis: { yaw: 0.2 }, lArm: { swing: 0.5, out: 0.2, elbow: 1.5 } },
      { at: 0.16, lean: 0.34, twist: 0.55, tilt: -0.05, headTurn: -0.2, head: -0.3, pelvis: { yaw: 0.28 }, lArm: { swing: 0.1, out: 0.18, elbow: 1.4 } },
      { at: 0.38, lean: 0.36, twist: 0.58, tilt: -0.04, headTurn: -0.15, head: -0.3, pelvis: { yaw: 0.3 }, lArm: { swing: 0, out: 0.16, elbow: 1.2 } },
    ],
  },
};

/** Catches only the reel has. */
const CATCHES = {
  // a ball taken at the top of a leap (§1.8): both hands, as high as he can reach off the turf
  'catch.leaping': {
    ...FOOTBALL_KINDS['catch.highPoint'],
    // (high and out in front of him: arms that go straight up over his head stretch the model's shoulders)
    meet: [0, 2.24, 0.34],
    rise: 0.24,
    // (the palms are close together under its nose: it drops into them steeply)
    spread: 0.3,
    // (his head goes back less far than a standing man's who takes it over his head: his eyes are on a ball that
    // is dropping steeply, and the model's neck goes only so far)
    keys: [
      { at: -0.2, lean: -0.06, head: -0.28 },
      { at: 0, lean: -0.08, head: -0.32 },
      { at: 0.34, lean: 0.08, head: 0 },
    ],
  },
  // a ball caught going out of bounds (§1.7; written for a sideline on his right): both hands, high and out over
  // the line, his trunk leaning out after it so that his weight is outside his feet before either is down; his
  // eyes are on the ball into his hands, never on his feet
  'catch.sideline': {
    ...FOOTBALL_KINDS['catch.highPoint'],
    meet: [-0.3, 1.84, 0.3],
    // (the palms are close together under its nose: a ball that drops in from behind him goes through the fingers
    // of hands laid further round it)
    spread: 0.45,
    // (his shoulders are turned out to it before it is there: the ball comes from behind him, and eyes that had
    // to find it in its last tenth of a second would turn his trunk faster than a trunk turns)
    // prettier-ignore
    keys: [
      { at: -0.5, lean: 0, twist: 0, tilt: 0, head: -0.1, headTurn: 0, pelvis: { drop: 0 } },
      { at: -0.28, lean: -0.03, twist: -0.22, tilt: 0.14, head: -0.22, headTurn: -0.15, pelvis: { drop: 0 } },
      { at: -0.1, lean: -0.04, twist: -0.3, tilt: 0.24, head: -0.3, headTurn: -0.18, pelvis: { drop: 0 } },
      { at: 0, lean: -0.04, twist: -0.3, tilt: 0.31, head: -0.32, headTurn: -0.18, pelvis: { drop: 0.02 } },
      // (the foot is down and the toe is dragged: he is falling out over them, the ball coming in to his chest)
      { at: 0.16, lean: 0.02, twist: -0.24, tilt: 0.46, head: -0.2, headTurn: -0.15, pelvis: { drop: 0.05 } },
      { at: 0.32, lean: 0.06, twist: -0.16, tilt: 0.46, head: -0.1, headTurn: -0.12, pelvis: { drop: 0.06 } },
      { at: 0.6, lean: 0.12, twist: 0, tilt: 0.2, head: 0.05, headTurn: 0, pelvis: { drop: 0.04 } },
      { at: 0.95, lean: 0, twist: 0, tilt: 0, head: 0, headTurn: 0, pelvis: { drop: 0 } },
    ],
  },
};

/** Hands that find a man and do not keep him. */
const MISSES = {
  // a tackler's near hand on the back of a runner who is turning out of it (§1.2: the hand slides along the
  // shoulder and the back, it does not go through him): laid on for a moment, and left behind
  'tackle.slides': {
    surface: 'palm',
    mode: 'none',
    hands: 1,
    target: 'back',
    rise: 0.14,
    fall: 0.06,
  },
};

/** What a runner's body says while his feet do something else, and a tackler's as he waits and as he misses. */
const FEINTS = {
  // the juke's sell and the cut under it (§1.1: written for a fake to his right and a cut to his left, and seen in
  // a mirror for the other way; its time is
  // the moment the plant foot lands): head, eyes and shoulders go to the fake first, his hips drop behind the
  // planted foot, then his head snaps to the new lane ahead of his shoulders and he leans into it
  'juke.sell': {
    over: true,
    rise: 0.1,
    // prettier-ignore
    keys: [
      { at: -0.22, headTurn: 0, twist: 0, tilt: 0, lean: 0, pelvis: { drop: 0 } },
      { at: -0.08, headTurn: -0.5, twist: -0.3, tilt: 0.1, lean: 0.04, pelvis: { drop: 0.07 } },
      { at: 0.06, headTurn: -0.45, twist: -0.34, tilt: 0.14, lean: 0.06, pelvis: { drop: 0.11 } },
      { at: 0.16, headTurn: 0.5, twist: -0.1, tilt: 0.02, lean: 0.08, pelvis: { drop: 0.1 } },
      { at: 0.3, headTurn: 0.35, twist: 0.26, tilt: -0.12, lean: 0.1, pelvis: { drop: 0.06 } },
      { at: 0.6, headTurn: 0.1, twist: 0.1, tilt: -0.06, lean: 0.08, pelvis: { drop: 0.02 } },
      { at: 0.95, headTurn: 0, twist: 0, tilt: 0, lean: 0, pelvis: { drop: 0 } },
    ],
  },
  // a tackler broken down in the open field (§4.2, §1.1): feet chopping, knees bent, hips low, back flat, eyes up
  // on the near hip, arms bent and up
  breakdown: {
    over: true,
    rise: 0.3,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: -0.4, lean: 0.3, head: -0.25, pelvis: { drop: 0.08 }, lArm: { swing: 0.5, out: 0.3, elbow: 1.5 }, rArm: { swing: 0.5, out: 0.3, elbow: 1.5 } },
      { at: 0, lean: 0.46, head: -0.36, pelvis: { drop: 0.13 }, lArm: { swing: 0.6, out: 0.4, elbow: 1.4 }, rArm: { swing: 0.6, out: 0.4, elbow: 1.4 } },
      { at: 0.24, lean: 0.46, head: -0.36, pelvis: { drop: 0.13 }, lArm: { swing: 0.6, out: 0.4, elbow: 1.4 }, rArm: { swing: 0.6, out: 0.4, elbow: 1.4 } },
    ],
  },
  // the hesitation (§1.5; its time is the reload, the hard step he bursts from): his trunk comes up and his head
  // with it, as if he were reading the field, with a small shimmy of head and shoulders to the inside; then his
  // hips drop and his trunk snaps forward over the step, and he drives out of it
  hesitate: {
    over: true,
    rise: 0.12,
    // prettier-ignore
    keys: [
      { at: -0.6, lean: 0, head: 0, headTurn: 0, twist: 0, pelvis: { drop: 0 }, lArm: { swing: 0, elbow: 0 } },
      { at: -0.38, lean: 0.03, head: -0.12, headTurn: 0.16, twist: 0.1, pelvis: { drop: -0.02 }, lArm: { swing: -0.3, elbow: -0.6 } },
      { at: -0.14, lean: 0.04, head: -0.1, headTurn: 0.1, twist: 0.06, pelvis: { drop: -0.01 }, lArm: { swing: -0.3, elbow: -0.6 } },
      { at: 0.04, lean: 0.2, head: 0.04, headTurn: 0, twist: 0, pelvis: { drop: 0.09 }, lArm: { swing: -0.35, elbow: -0.2 } },
      { at: 0.4, lean: 0.16, head: 0, headTurn: 0, twist: 0, pelvis: { drop: 0.04 }, lArm: { swing: 0, elbow: 0 } },
      { at: 0.9, lean: 0, head: 0, headTurn: 0, twist: 0, pelvis: { drop: 0 }, lArm: { swing: 0, elbow: 0 } },
    ],
  },
  // the spin (§1.2; written for a turn to his left; its time is the first foot's landing): his hips drop and his
  // trunk stays forward over them; his head goes round ahead of his shoulders, and has found the field again while
  // his body is still coming round; he drives out of it leaning
  'spin.turn': {
    over: true,
    rise: 0.14,
    // prettier-ignore
    keys: [
      { at: -0.45, lean: 0, twist: 0, tilt: 0, headTurn: 0, pelvis: { drop: 0 } },
      { at: -0.12, lean: 0.16, twist: 0.1, tilt: 0, headTurn: 0.2, pelvis: { drop: 0.08 } },
      { at: 0.1, lean: 0.24, twist: 0.26, tilt: 0.06, headTurn: 0.6, pelvis: { drop: 0.12 } },
      { at: 0.4, lean: 0.26, twist: 0.2, tilt: 0.06, headTurn: 0.55, pelvis: { drop: 0.12 } },
      { at: 0.66, lean: 0.28, twist: 0.06, tilt: 0.02, headTurn: 0.2, pelvis: { drop: 0.1 } },
      { at: 0.9, lean: 0.22, twist: 0, tilt: 0, headTurn: 0, pelvis: { drop: 0.06 } },
      { at: 1.4, lean: 0, twist: 0, tilt: 0, headTurn: 0, pelvis: { drop: 0 } },
    ],
  },
  // a tackler whose man has turned out of his arms (its time is the moment his arms close; written for a man
  // gone by on his left): the near arm folds in across his chest as the runner's back leaves it, the far arm comes
  // round after it, both close on where the runner was; his chest goes on down over his feet and his head comes
  // round after the man, late; then his arms come apart again, out in front of him, for the turf
  'wraps.air': {
    over: true,
    rise: 0.12,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: -0.2, lean: 0.45, twist: 0, head: -0.3, headTurn: 0, pelvis: { drop: 0.09 }, lArm: { swing: 0.95, out: 0.6, elbow: 1.0 }, rArm: { swing: 0.95, out: 0.6, elbow: 1.0 } },
      // (the runner's shoulder and the ball in his far arm come round past the near arm: it is knocked up and
      // back, folded, and is not in their way)
      { at: -0.09, lean: 0.48, twist: 0.1, head: -0.3, headTurn: 0.15, pelvis: { drop: 0.1 }, lArm: { swing: -0.15, out: 0.7, elbow: 1.8 }, rArm: { swing: 1.1, out: 0.4, elbow: 0.9 } },
      { at: 0.02, lean: 0.52, twist: 0.2, head: -0.32, headTurn: 0.3, pelvis: { drop: 0.1 }, lArm: { swing: 0.3, out: 0.45, elbow: 1.8 }, rArm: { swing: 1.2, out: 0.1, elbow: 0.8 } },
      { at: 0.18, lean: 0.62, twist: 0.3, head: -0.3, headTurn: 0.6, pelvis: { drop: 0.1 }, lArm: { swing: 1.1, out: -0.15, elbow: 1.5 }, rArm: { swing: 1.25, out: -0.3, elbow: 1.2 } },
      // (they have closed on nothing and he is going over his feet: they fly out from his sides)
      { at: 0.3, lean: 0.7, twist: 0.12, head: -0.25, headTurn: 0.3, pelvis: { drop: 0.08 }, lArm: { swing: 0.95, out: 0.95, elbow: 0.5 }, rArm: { swing: 0.95, out: 0.95, elbow: 0.5 } },
    ],
  },
  // the hurdle (§1.3; its time is the moment the take-off foot leaves the turf; written for a leap off the left
  // foot): his hips dip a little on the last step and he drives up off it; in the air the right knee comes up and
  // the leg goes out ahead of him, a little bent, the left leg folds with its knee out to the side and is then
  // driven forward at the knee; his trunk stays forward over the lead leg and his free arm reaches forward across
  // him; he lands under his hips, the knee giving. `legs`: his legs are these keys' while he is in the air
  'hurdle.over': {
    over: true,
    rise: 0.12,
    legs: [0, 0.57],
    // prettier-ignore
    keys: [
      { at: -0.36, lean: 0, head: 0, pelvis: { drop: 0 }, lArm: { swing: 0, out: 0, elbow: 0 } },
      { at: -0.12, lean: 0.05, head: 0, pelvis: { drop: 0.05 }, lArm: { swing: 0, out: 0, elbow: 0 } },
      { at: 0, lean: 0.18, head: -0.1, pelvis: { drop: 0 }, lArm: { swing: 0.2, out: -0.1, elbow: -0.2 }, rLeg: { hip: 1.2, knee: 1.25 }, lLeg: { hip: -0.5, knee: 0.25 } },
      { at: 0.14, lean: 0.32, head: -0.22, pelvis: { drop: 0 }, lArm: { swing: 0.45, out: -0.2, elbow: -0.5 }, rLeg: { hip: 1.5, knee: 0.6 }, lLeg: { hip: -0.3, out: 0.45, knee: 1.35 } },
      { at: 0.3, lean: 0.4, head: -0.3, pelvis: { drop: 0 }, lArm: { swing: 0.55, out: -0.25, elbow: -0.6 }, rLeg: { hip: 1.45, knee: 0.3 }, lLeg: { hip: 0.35, out: 0.9, knee: 1.9 } },
      { at: 0.45, lean: 0.32, head: -0.2, pelvis: { drop: 0 }, lArm: { swing: 0.3, out: -0.1, elbow: -0.3 }, rLeg: { hip: 0.95, knee: 0.22 }, lLeg: { hip: 0.95, out: 0.5, knee: 1.8 } },
      { at: 0.57, lean: 0.24, head: -0.1, pelvis: { drop: 0 }, lArm: { swing: 0.1, out: 0, elbow: -0.1 }, rLeg: { hip: 0.5, knee: 0.2 }, lLeg: { hip: 1.2, out: 0.15, knee: 1.5 } },
      { at: 0.74, lean: 0.24, head: 0, pelvis: { drop: 0.07 }, lArm: { swing: 0, out: 0, elbow: 0 } },
      { at: 1.05, lean: 0, head: 0, pelvis: { drop: 0 }, lArm: { swing: 0, out: 0, elbow: 0 } },
    ],
  },
  // a tackler who goes low (§1.3; its time is the moment he leaves his feet): his hips and his shoulder come
  // down to the height of the runner's thighs, his arms go out low in front of him for the knees, and his head
  // goes down, which is the fault that beats him
  'cut.low': {
    over: true,
    rise: 0.2,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: -0.4, lean: 0.2, head: -0.2, pelvis: { drop: 0.03 }, lArm: { swing: 0.5, out: 0.3, elbow: 1.4 }, rArm: { swing: 0.5, out: 0.3, elbow: 1.4 } },
      { at: -0.14, lean: 0.58, head: -0.12, pelvis: { drop: 0.15 }, lArm: { swing: 0.9, out: 0.35, elbow: 0.9 }, rArm: { swing: 0.9, out: 0.35, elbow: 0.9 } },
      { at: 0, lean: 0.8, head: 0.1, pelvis: { drop: 0.22 }, lArm: { swing: 1.3, out: 0.3, elbow: 0.5 }, rArm: { swing: 1.3, out: 0.3, elbow: 0.5 } },
      { at: 0.1, lean: 0.8, head: 0.15, pelvis: { drop: 0.22 }, lArm: { swing: 1.3, out: 0.3, elbow: 0.5 }, rArm: { swing: 1.3, out: 0.3, elbow: 0.5 } },
    ],
  },
  // the toe drag (§1.7; its time is the moment the toe is laid on the turf; written for the right foot, with the
  // left planted): the leg comes through low, its toe pointed hard, is laid on the turf behind him and stays on
  // it while his hips go on, so that it is stretched out behind him by the time it lifts. `legs`: the leg is
  // these keys' for that long; what keeps the toe on the turf and not in it is the turf itself (feetOffTurf)
  'toe.drags': {
    over: true,
    rise: 0.1,
    legs: [-0.1, 0.4],
    // prettier-ignore
    keys: [
      { at: -0.12, rLeg: { hip: 0.1, knee: 0.95, ankle: -0.6 } },
      { at: 0, rLeg: { hip: -0.16, knee: 0.5, ankle: -0.85 } },
      { at: 0.1, rLeg: { hip: -0.4, knee: 0.28, ankle: -0.85 } },
      { at: 0.2, rLeg: { hip: -0.58, knee: 0.14, ankle: -0.85 } },
      { at: 0.27, rLeg: { hip: -0.32, knee: 0.75, ankle: -0.7 } },
      { at: 0.36, rLeg: { hip: 0.25, knee: 1.1, ankle: -0.3 } },
      { at: 0.44, rLeg: { hip: 0.6, knee: 0.9, ankle: -0.1 } },
    ],
  },
  // the foot he stood on for a toe-tap, as it leaves the turf (its time is that moment; written for the left
  // foot): its heel folds up under him and the knee comes through, so it crosses the line well clear of the paint
  'foot.lifts': {
    over: true,
    rise: 0.1,
    legs: [0, 0.34],
    // prettier-ignore
    keys: [
      { at: 0, lLeg: { hip: -0.35, knee: 0.5 } },
      { at: 0.12, lLeg: { hip: -0.1, knee: 1.35 } },
      { at: 0.24, lLeg: { hip: 0.35, knee: 1.3 } },
      { at: 0.36, lLeg: { hip: 0.55, knee: 0.8 } },
    ],
  },
  // a touchdown (its time is the moment the arm is up; written for a ball in his right arm): the free arm goes
  // straight up, and his head with it
  scores: {
    over: true,
    rise: 0.2,
    takes: ['lArm'],
    // prettier-ignore
    keys: [
      { at: -0.34, head: 0, lArm: { swing: 0.25, out: 0.2, elbow: 0.9 } },
      { at: -0.14, head: -0.1, lArm: { swing: 1.6, out: 0.35, elbow: 1.2 } },
      { at: 0, head: -0.2, lArm: { swing: 2.85, out: 0.35, elbow: 0.25 } },
      { at: 0.3, head: -0.22, lArm: { swing: 2.9, out: 0.4, elbow: 0.2 } },
    ],
  },
  // both arms up and out, a V (its time is the moment they are up): a quarterback who has seen it caught. (Not
  // straight up: the model's shoulders stretch further than its skin goes)
  'arms.up': {
    over: true,
    rise: 0.2,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: -0.36, head: 0, lean: 0, lArm: { swing: 0.2, out: 0.2, elbow: 0.9 }, rArm: { swing: 0.2, out: 0.2, elbow: 0.9 } },
      { at: -0.14, head: -0.1, lean: -0.04, lArm: { swing: 1.6, out: 0.4, elbow: 1.1 }, rArm: { swing: 1.6, out: 0.4, elbow: 1.1 } },
      { at: 0, head: -0.2, lean: -0.06, lArm: { swing: 2.55, out: 0.6, elbow: 0.3 }, rArm: { swing: 2.55, out: 0.6, elbow: 0.3 } },
      { at: 0.3, head: -0.2, lean: -0.06, lArm: { swing: 2.6, out: 0.64, elbow: 0.25 }, rArm: { swing: 2.6, out: 0.64, elbow: 0.25 } },
    ],
  },
  // a defender who has been beaten at the sideline (§1.7; its time is the moment he has pulled up): his arms
  // come out from his sides, palms up, and his head goes to the official
  appeals: {
    over: true,
    rise: 0.3,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: -0.3, head: 0, headTurn: 0, lArm: { swing: 0.2, out: 0.3, elbow: 0.8 }, rArm: { swing: 0.2, out: 0.3, elbow: 0.8 } },
      { at: 0, head: -0.1, headTurn: 0.5, lArm: { swing: 0.35, out: 0.95, elbow: 0.5, roll: 1.2 }, rArm: { swing: 0.35, out: 0.95, elbow: 0.5, roll: 1.2 } },
      { at: 0.6, head: -0.1, headTurn: 0.6, lArm: { swing: 0.4, out: 1.05, elbow: 0.4, roll: 1.2 }, rArm: { swing: 0.4, out: 1.05, elbow: 0.4, roll: 1.2 } },
    ],
  },
  // a tackler who has settled too early (§1.5): his chest and his hips have come up, his weight is back on his
  // heels, his hands have come down
  settles: {
    over: true,
    rise: 0.25,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: -0.2, lean: 0.4, head: -0.32, pelvis: { drop: 0.11 }, lArm: { swing: 0.6, out: 0.4, elbow: 1.4 }, rArm: { swing: 0.6, out: 0.4, elbow: 1.4 } },
      { at: 0.1, lean: 0.14, head: -0.12, pelvis: { drop: 0.04 }, lArm: { swing: 0.35, out: 0.35, elbow: 1.2 }, rArm: { swing: 0.35, out: 0.35, elbow: 1.2 } },
      { at: 0.42, lean: 0.1, head: -0.1, pelvis: { drop: 0.03 }, lArm: { swing: 0.3, out: 0.32, elbow: 1.1 }, rArm: { swing: 0.3, out: 0.32, elbow: 1.1 } },
    ],
  },
  // a lunge from flat feet at a man already going by on his left (its time is the lunge's): the near arm goes out
  // for the hip, the far shoulder comes round after it, and his weight goes over his front foot
  'lunge.late': {
    over: true,
    rise: 0.14,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: -0.14, lean: 0.12, twist: 0, head: -0.1, headTurn: 0, pelvis: { drop: 0.03 }, lArm: { swing: 0.3, out: 0.32, elbow: 1.1 }, rArm: { swing: 0.3, out: 0.32, elbow: 1.1 } },
      { at: 0.1, lean: 0.4, twist: 0.3, head: -0.3, headTurn: 0.35, pelvis: { drop: 0.1 }, lArm: { swing: 1.2, out: 0.7, elbow: 0.3 }, rArm: { swing: 0.5, out: 0.3, elbow: 1.0 } },
      { at: 0.36, lean: 0.56, twist: 0.42, head: -0.34, headTurn: 0.4, pelvis: { drop: 0.12 }, lArm: { swing: 1.35, out: 0.85, elbow: 0.12 }, rArm: { swing: 0.9, out: 0.2, elbow: 0.6 } },
    ],
  },
  // a defender's late reach for a ball that is not his (§1.6; its time is the catch's; written for a ball that comes
  // over on his right): his outside arm goes up after the ball, late, and is a forearm short
  'reach.ball': {
    over: true,
    rise: 0.14,
    takes: ['rArm'],
    // (his head is his eyes' own: a script has him look at the ball, late)
    // prettier-ignore
    keys: [
      { at: -0.3, twist: 0, rArm: { swing: 0.6, out: 0.2, elbow: 1.3 } },
      { at: -0.08, twist: -0.12, rArm: { swing: 2.0, out: 0.3, elbow: 0.55 } },
      { at: 0.06, twist: -0.16, rArm: { swing: 2.3, out: 0.28, elbow: 0.3 } },
      { at: 0.3, twist: 0, rArm: { swing: 1.2, out: 0.3, elbow: 0.9 } },
      { at: 0.44, twist: 0, rArm: { swing: 0.5, out: 0.2, elbow: 1.3 } },
    ],
  },
  // an arm tackle at the air (written for a runner gone by on his right; its time is the reach's): his weight is
  // going the other way, his trunk twists back after the runner and both arms go out to where the runner was
  'reach.across': {
    over: true,
    rise: 0.12,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: -0.12, lean: 0.46, twist: 0, tilt: 0, head: -0.36, headTurn: 0, pelvis: { drop: 0.13 }, lArm: { swing: 0.6, out: 0.4, elbow: 1.4 }, rArm: { swing: 0.6, out: 0.4, elbow: 1.4 } },
      { at: 0.08, lean: 0.5, twist: -0.45, tilt: -0.1, head: -0.3, headTurn: -0.5, pelvis: { drop: 0.12 }, lArm: { swing: 1.25, out: -0.25, elbow: 0.5 }, rArm: { swing: 1.1, out: 0.95, elbow: 0.25 } },
      { at: 0.24, lean: 0.56, twist: -0.6, tilt: -0.16, head: -0.25, headTurn: -0.6, pelvis: { drop: 0.1 }, lArm: { swing: 1.3, out: -0.4, elbow: 0.3 }, rArm: { swing: 1.0, out: 1.15, elbow: 0.15 } },
    ],
  },
};

/** Falls only the reel has. */
const FALLS = {
  // the ankle breaker (§1.1, §4.2): the core's fall to the side (his feet go from under him the wrong way: the
  // outside of his thigh, his hip, then his side and his under arm), and then he is not out of it: he pushes his
  // chest up off the turf on the hand that broke his fall, his hips still down, and his head comes round after
  // the man who beat him. (Getting up from it, ../../../motion/react.js `getUp.side`, begins where the fall ends:
  // begun sooner it lifts his hips while the fall is still settling.)
  ankleBreaker: {
    ...REACTIONS.fallSide,
    // prettier-ignore
    keys: [
      ...REACTIONS.fallSide.keys.slice(0, -1),
      { at: 0.95, lean: 0.14, twist: 0.08, tilt: 0.22, head: 0, headTurn: 0.45, headTilt: 0.3, pelvis: { pitch: 0.08, yaw: 0, roll: -1.42 }, lArm: { swing: 0.55, out: 0.85, elbow: 0.8 }, rArm: { swing: 0.8, out: 0.2, elbow: 1.0 }, lLeg: { hip: 1.35, knee: 1.85, out: 0.08, twist: 0.05 }, rLeg: { hip: 0.8, knee: 1.2, out: 0.14 } },
      { at: 1.3, lean: 0.18, twist: 0.14, tilt: 0.4, head: -0.05, headTurn: 0.75, headTilt: 0.15, pelvis: { pitch: 0.1, yaw: 0, roll: -1.36 }, lArm: { swing: 0.5, out: 0.8, elbow: 0.6 }, rArm: { swing: 0.9, out: 0.2, elbow: 0.9 }, lLeg: { hip: 1.3, knee: 1.9, out: 0.1, twist: 0 }, rLeg: { hip: 0.85, knee: 1.35, out: 0.18 } },
    ],
  },
  // a cut tackle that finds nothing (§1.3, §4.3): from low he leaves his feet forward and down, his arms reaching
  // and his head down; his hands are on the turf at once, then his forearms, his chest and his thighs; he slides
  // on under the man who has gone over him, and lies; then his head comes up and round after him
  diveLow: {
    travel: null, // he goes on as he was going
    slide: { from: 0.36, mu: 0.8 },
    steps: [],
    // (he is a third of a second in the air, head down: his hands are on the turf well before his chest is)
    air: [0.03, 0.36],
    heights: [0.72, 0.24], // his hips as he leaves the turf (he has gone low) and as he lands
    down: 0.36,
    lands: ['Hand|Fore', 'chest'],
    // prettier-ignore
    plants: [
      // (once he lies still: his hands are drawn back under his shoulders, and he comes up onto his forearms)
      { limb: 'lHand', t: [1.2, 99], at: [0.3, 0.6], rides: 1.2, prop: true, pole: [0.85, 0.1, -0.5], reach: 0.3, lift: 0.06 },
      { limb: 'rHand', t: [1.26, 99], at: [-0.3, 0.58], rides: 1.26, prop: true, pole: [0.85, 0.1, -0.5], reach: 0.3, lift: 0.06 },
    ],
    // prettier-ignore
    keys: [
      { at: 0, lean: 0.6, head: 0.1, pelvis: { pitch: 0.1 }, lArm: { swing: 1.3, out: 0.3, elbow: 0.5 }, rArm: { swing: 1.3, out: 0.3, elbow: 0.5 }, lLeg: { hip: 0.5, knee: 0.9, out: 0.08 }, rLeg: { hip: -0.3, knee: 0.4, out: 0.08 } },
      { at: 0.1, lean: 0.5, head: 0.05, pelvis: { pitch: 0.8 }, lArm: { swing: 1.75, out: 0.3, elbow: 0.35 }, rArm: { swing: 1.75, out: 0.3, elbow: 0.35 }, lLeg: { hip: 0.05, knee: 0.5, out: 0.1 }, rLeg: { hip: -0.3, knee: 0.3, out: 0.1 } },
      { at: 0.2, lean: 0.36, head: -0.35, pelvis: { pitch: 1.4 }, lArm: { swing: 2.1, out: 0.35, elbow: 0.3 }, rArm: { swing: 2.1, out: 0.35, elbow: 0.3 }, lLeg: { hip: -0.15, knee: 0.28, out: 0.1 }, rLeg: { hip: -0.25, knee: 0.25, out: 0.1 } },
      // (head down, his feet up behind him: his hands and then his forearms have the turf, his chest is coming to it)
      { at: 0.3, lean: 0.24, head: -0.6, pelvis: { pitch: 1.62 }, lArm: { swing: 2.3, out: 0.4, elbow: 0.5 }, rArm: { swing: 2.3, out: 0.4, elbow: 0.5 }, lLeg: { hip: -0.2, knee: 0.3, out: 0.1 }, rLeg: { hip: -0.28, knee: 0.22, out: 0.1 } },
      { at: 0.4, lean: 0.12, head: -0.55, pelvis: { pitch: 1.5 }, lArm: { swing: 2.35, out: 0.45, elbow: 0.7 }, rArm: { swing: 2.35, out: 0.45, elbow: 0.7 }, lLeg: { hip: -0.1, knee: 0.2, out: 0.12 }, rLeg: { hip: -0.14, knee: 0.16, out: 0.12 } },
      { at: 0.69, lean: 0.04, head: -0.6, headTurn: 0.15, pelvis: { pitch: 1.54 }, lArm: { swing: 2.2, out: 0.62, elbow: 0.95 }, rArm: { swing: 2.2, out: 0.65, elbow: 0.9 }, lLeg: { hip: -0.03, knee: 0.34, out: 0.15 }, rLeg: { hip: -0.05, knee: 0.18, out: 0.14 } },
      { at: 1.05, lean: -0.05, twist: 0, head: -0.5, headTurn: 0.4, pelvis: { pitch: 1.55 }, lArm: { swing: 2.2, out: 0.72, elbow: 1.2 }, rArm: { swing: 2.2, out: 0.7, elbow: 1.2 }, lLeg: { hip: 0.1, knee: 0.3, out: 0.16 }, rLeg: { hip: 0.1, knee: 0.16, out: 0.14 } },
      // he comes up onto his forearms, and his head comes round after the man who has gone over him
      { at: 1.5, lean: -0.32, twist: 0.22, head: -0.55, headTurn: 0.95, pelvis: { pitch: 1.55 }, lArm: { swing: 1.8, out: 0.55, elbow: 1.5 }, rArm: { swing: 1.75, out: 0.5, elbow: 1.45 }, lLeg: { hip: 0.14, knee: 0.3, out: 0.16 }, rLeg: { hip: 0.14, knee: 0.16, out: 0.14 } },
      { at: 2.05, lean: -0.34, twist: 0.26, head: -0.5, headTurn: 1.0, pelvis: { pitch: 1.55 }, lArm: { swing: 1.8, out: 0.55, elbow: 1.5 }, rArm: { swing: 1.75, out: 0.5, elbow: 1.45 }, lLeg: { hip: 0.14, knee: 0.34, out: 0.16 }, rLeg: { hip: 0.14, knee: 0.16, out: 0.14 } },
    ],
  },
  // a man carried on over his feet, his chest ahead of them, goes down on his front (§4.2: knees, then hands and
  // forearms, then chest; he slides a little, and his head is turned aside): he goes on as he was going, his
  // knees fold and come down ahead of his hips, his hands go out for the turf and ride it with him, his chest
  // comes down between them
  stumbleDown: {
    travel: null,
    slide: { from: 0.22, mu: 0.9 },
    steps: [],
    off: 0.1,
    down: 0.26,
    lands: ['Shin', 'Hand|Fore', 'chest'],
    // prettier-ignore
    plants: [
      { limb: 'lHand', t: [0.36, 99], at: [0.3, 0.86], rides: 0.37, prop: true, pole: [0.85, 0.1, -0.5], lift: 0.25 },
      { limb: 'rHand', t: [0.38, 99], at: [-0.3, 0.84], rides: 0.39, prop: true, pole: [0.85, 0.1, -0.5], lift: 0.25 },
    ],
    // prettier-ignore
    keys: [
      // (his arms are out from his sides for a balance he has lost; then they go out in front of him for the turf)
      { at: 0, height: 0.86, lean: 0.6, twist: 0, tilt: 0, head: -0.25, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: 0 }, lArm: { swing: 0.95, out: 0.95, elbow: 0.5 }, rArm: { swing: 0.95, out: 0.95, elbow: 0.5 } },
      { at: 0.12, height: 0.68, lean: 0.7, twist: 0, tilt: 0, head: -0.1, headTurn: 0, headTilt: 0, pelvis: { pitch: 0.1, yaw: 0, roll: 0 }, lArm: { swing: 1.25, out: 0.75, elbow: 0.6 }, rArm: { swing: 1.25, out: 0.75, elbow: 0.6 } },
      // his knees are down: he is falling on over them, his hands going out for the turf
      { at: 0.26, height: 0.44, lean: 0.62, twist: 0, tilt: 0, head: 0.1, headTurn: 0, headTilt: 0, pelvis: { pitch: 0.45, yaw: 0, roll: 0 }, lArm: { swing: 1.8, out: 0.4, elbow: 0.5 }, rArm: { swing: 1.8, out: 0.4, elbow: 0.5 }, lLeg: { hip: 0.75, knee: 1.9, out: 0.15, ankle: -0.7 }, rLeg: { hip: 0.7, knee: 1.85, out: 0.15, ankle: -0.7 } },
      // his hands take it, then his chest reaches the turf: his head turns aside
      { at: 0.48, height: 0.16, lean: 0.3, twist: 0, tilt: 0, head: -0.45, headTurn: 0.4, headTilt: 0, pelvis: { pitch: 1.15, yaw: 0, roll: 0 }, lArm: { swing: 2.3, out: 0.6, elbow: 1.0 }, rArm: { swing: 2.3, out: 0.6, elbow: 1.0 }, lLeg: { hip: 0.25, knee: 0.8, out: 0.15, ankle: -0.7 }, rLeg: { hip: 0.2, knee: 0.7, out: 0.15, ankle: -0.7 } },
      { at: 0.74, height: 0, lean: 0.08, twist: 0, tilt: 0, head: -0.6, headTurn: 0.65, headTilt: 0, pelvis: { pitch: 1.5, yaw: 0, roll: 0 }, lArm: { swing: 2.45, out: 0.7, elbow: 1.1 }, rArm: { swing: 2.4, out: 0.7, elbow: 1.0 }, lLeg: { hip: 0.02, knee: 0.3, out: 0.15, ankle: -0.6 }, rLeg: { hip: 0, knee: 0.22, out: 0.12, ankle: -0.6 } },
      { at: 1.05, lean: -0.05, twist: 0, tilt: 0, head: -0.55, headTurn: 0.7, headTilt: 0, pelvis: { pitch: 1.55, yaw: 0, roll: 0 }, lArm: { swing: 2.45, out: 0.7, elbow: 1.2 }, rArm: { swing: 2.4, out: 0.7, elbow: 1.1 }, lLeg: { hip: -0.02, knee: 0.22, out: 0.16, ankle: -0.6 }, rLeg: { hip: -0.04, knee: 0.14, out: 0.14, ankle: -0.6 } },
    ],
  },
};

/** The catalogue football's tricks are compiled with. */
export const REEL = Object.freeze({
  kinds: Object.freeze({ ...FOOTBALL_KINDS, ...CONTACT, ...STIFF_ARM, ...MISSES, ...CATCHES, ...THROWS }),
  reactions: Object.freeze({ ...REACTIONS, ...FEINTS, ...FALLS }),
  grips: GRIPS,
});
