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

/** The catalogue football's tricks are compiled with. */
export const REEL = Object.freeze({
  kinds: Object.freeze({ ...FOOTBALL_KINDS, ...CONTACT, ...STIFF_ARM }),
  reactions: Object.freeze({ ...REACTIONS }),
  grips: GRIPS,
});
