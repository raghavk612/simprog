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
      { at: -0.6, lean: 0, head: 0, headTurn: 0, twist: 0, pelvis: { drop: 0 } },
      { at: -0.38, lean: -0.13, head: -0.12, headTurn: 0.16, twist: 0.1, pelvis: { drop: -0.02 } },
      { at: -0.14, lean: -0.12, head: -0.1, headTurn: 0.1, twist: 0.06, pelvis: { drop: -0.01 } },
      { at: 0.04, lean: 0.2, head: 0.04, headTurn: 0, twist: 0, pelvis: { drop: 0.09 } },
      { at: 0.4, lean: 0.16, head: 0, headTurn: 0, twist: 0, pelvis: { drop: 0.04 } },
      { at: 0.9, lean: 0, head: 0, headTurn: 0, twist: 0, pelvis: { drop: 0 } },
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
  // over on his right): his head turns late, his outside arm goes up after the ball and is a forearm short
  'reach.ball': {
    over: true,
    rise: 0.14,
    takes: ['rArm'],
    // prettier-ignore
    keys: [
      { at: -0.3, head: 0, headTurn: 0, twist: 0, rArm: { swing: 0.6, out: 0.2, elbow: 1.3 } },
      { at: -0.08, head: -0.3, headTurn: -0.5, twist: -0.12, rArm: { swing: 2.2, out: 0.35, elbow: 0.5 } },
      { at: 0.06, head: -0.36, headTurn: -0.55, twist: -0.16, rArm: { swing: 2.5, out: 0.3, elbow: 0.25 } },
      { at: 0.3, head: -0.1, headTurn: -0.2, twist: 0, rArm: { swing: 1.2, out: 0.3, elbow: 0.9 } },
      { at: 0.44, head: 0, headTurn: 0, twist: 0, rArm: { swing: 0.5, out: 0.2, elbow: 1.3 } },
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

/** The catalogue football's tricks are compiled with. */
export const REEL = Object.freeze({
  kinds: Object.freeze({ ...FOOTBALL_KINDS, ...CONTACT, ...STIFF_ARM }),
  reactions: Object.freeze({ ...REACTIONS, ...FEINTS }),
  grips: GRIPS,
});
