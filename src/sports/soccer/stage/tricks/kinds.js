// The title reel's own touches and reactions: what only a trick needs, in the motion core's formats (a kind:
// ../../../motion/touch.js; a reaction: ../../../motion/react.js), and the catalogue every trick of soccer's reel is
// compiled with: the sport's shared kinds, its keeper's and its defenders', and these. Written for the right foot
// and seen in a mirror for the left, as every kind is.
//
// The references are docs/sport-motion/references/soccer-tricks.md: which foot and which part of it plays the ball,
// in what order, and what the move must not look like.
import { REACTIONS } from '../../../motion/index.js';
import { DEFEND } from '../../motion/defend.js';
import { KEEPER } from '../../motion/keeper.js';
import { SOCCER_KINDS } from '../../motion/kinds.js';

// A spin's standing foot is on its toes and turns with him (../../../motion/steps.js `pivot`): its heel this far up.
const ON_TOES = 0.3;

/** The roulette's three touches (§3 of the reference: right sole first, a turn to the left). */
const ROULETTE = {
  // drag 1: the sole's studs hook the top of the ball and pull it straight back towards the standing foot, which
  // has come down beside the ball's line and already turns on its toes under him
  'roulette.back': {
    surface: 'sole',
    mode: 'drag',
    k: 1,
    span: 0.22,
    meet: [-0.12, null, 0.42],
    toward: [0, 1, 0],
    toe: [0, -0.1, 0.99],
    path: [[0, -0.3]],
    plant: { x: 0.3, z: -0.15, yaw: 0.3, lead: 0.03, hold: 0.06, pivot: ON_TOES },
    stepOn: 0.2,
    stepOff: 0.1,
    turns: true,
    windup: 0.2,
    rise: 0.14,
    fall: 0.08,
    rates: { hip: 0, knee: 0 },
    // prettier-ignore
    keys: [
      { at: -0.14, lean: 0.08, head: 0.3, pelvis: { drop: 0.0 } },
      { at: 0, rLeg: {}, lean: 0.13, tilt: -0.08, head: 0.42, pelvis: { drop: 0.02 } },
      { at: 0.22, lean: 0.14, tilt: -0.04, head: 0.42, pelvis: { drop: 0.02 } },
    ],
  },
  // drag 2: he has turned his back; the other sole lands on top of the ball and drags it out to that foot's own
  // side and on round with him, while the foot he turned on comes off the grass (both are in the air for a moment)
  'roulette.on': {
    surface: 'sole',
    mode: 'drag',
    k: 1,
    span: 0.2,
    meet: [-0.12, null, 0.34],
    toward: [0, 1, 0],
    toe: [0, -0.1, 0.99],
    path: [
      [-0.28, -0.08],
      [-0.5, -0.3],
    ],
    plant: { x: 0.05, z: -0.3, yaw: 1.0, lead: 0.14, hold: -0.08, pivot: ON_TOES },
    stepOn: 0.14,
    stepOff: 0.18,
    turns: true,
    windup: 0.14,
    rise: 0.12,
    fall: 0.08,
    rates: { hip: 0, knee: 0 },
    // prettier-ignore
    keys: [
      { at: -0.1, lean: 0.13, head: 0.42, pelvis: { drop: 0.01 } },
      { at: 0, rLeg: {}, lean: 0.14, tilt: -0.06, head: 0.42, pelvis: { drop: 0.02 } },
      { at: 0.2, lean: 0.12, tilt: -0.02, head: 0.35, pelvis: { drop: 0.01 } },
    ],
  },
  // the way out: he is round; the laces push it on up the pitch, a stride's length, and he goes after it
  'roulette.away': {
    surface: 'laces',
    mode: 'strike',
    k: 1.1,
    meet: [-0.13, null, 0.36],
    toe: [0.08, -0.5, 0.86],
    plant: { x: 0.4, z: -0.3, yaw: 0.05, lead: 0.14, hold: 0.1 },
    windup: 0.25,
    rise: 0.12,
    fall: 0.06,
    rates: { hip: 5, knee: -8 },
    speedRef: 6,
    // (a short follow-through: the foot is down again as his next stride, before the standing foot leaves)
    // prettier-ignore
    keys: [
      { at: -0.1, rLeg: { hip: -0.28, knee: 0.55 }, head: 0.35, pelvis: { drop: 0.02 } },
      { at: 0, rLeg: {}, head: 0.3, pelvis: { drop: 0.02 } },
      { at: 0.08, rLeg: { hip: 0.12, knee: -0.08 }, head: 0.1, pelvis: { drop: 0.0 } },
    ],
  },
};

/** What a trick lays over the man who does it: his arms and his trunk through the move (the legs are the touches'). */
const FLAIR = {
  // a roulette's turn: the arm on the first foot's side comes across him to start it and then up and out, its
  // forearm to the defender, as he goes round; both arms out and low for balance with his back turned; and in again
  // as he comes out of it. His back stays up over the ball: the touches lean him to it, and this takes some of that
  // off through the second half of the turn, where he is also leaning into his way out
  'roulette.turn': {
    over: true,
    rise: 0.16,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: 0, lean: 0, lArm: { swing: -0.25, out: 0.38, elbow: 0.8 }, rArm: { swing: 0.45, out: 0.38, elbow: 0.95 } },
      { at: 0.24, lean: -0.05, lArm: { swing: -0.3, out: 0.5, elbow: 0.75 }, rArm: { swing: 0.3, out: 0.62, elbow: 1.2 } },
      { at: 0.46, lean: -0.12, lArm: { swing: 0.05, out: 0.48, elbow: 0.8 }, rArm: { swing: -0.1, out: 0.5, elbow: 0.85 } },
      { at: 0.68, lean: -0.14, lArm: { swing: 0.25, out: 0.45, elbow: 0.8 }, rArm: { swing: -0.3, out: 0.42, elbow: 0.8 } },
      { at: 0.92, lean: -0.04, lArm: { swing: 0.3, out: 0.28, elbow: 1.0 }, rArm: { swing: -0.3, out: 0.26, elbow: 1.0 } },
    ],
  },
};

/** What a beaten defender does that the sport's own defenders do not (../../motion/defend.js has the rest). */
const BEATEN = {
  // he goes for a ball that is pulled away as he goes: his weight thrown onto the front foot, his trunk over it,
  // his arms out for a balance he no longer has, and then upright again, a beat late
  'stab.miss': {
    over: true,
    rise: 0.1,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: 0, lean: 0, tilt: 0, head: 0, pelvis: { drop: 0 }, lArm: { swing: 0.2, out: 0.35, elbow: 0.8 }, rArm: { swing: 0.2, out: 0.35, elbow: 0.8 } },
      { at: 0.16, lean: 0.2, tilt: -0.08, head: 0.15, pelvis: { drop: 0.07 }, lArm: { swing: -0.35, out: 0.7, elbow: 0.5 }, rArm: { swing: 0.55, out: 0.4, elbow: 0.9 } },
      { at: 0.42, lean: 0.1, tilt: 0.1, head: 0.1, pelvis: { drop: 0.05 }, lArm: { swing: -0.05, out: 0.8, elbow: 0.6 }, rArm: { swing: 0.75, out: 0.2, elbow: 1.2 } },
      { at: 0.8, lean: 0.04, tilt: 0.1, head: 0, pelvis: { drop: 0.02 }, lArm: { swing: -0.1, out: 0.6, elbow: 0.7 }, rArm: { swing: 0.3, out: 0.4, elbow: 0.9 } },
      { at: 1.05, lean: 0, tilt: 0, head: 0, pelvis: { drop: 0 }, lArm: { swing: 0.05, out: 0.2, elbow: 0.6 }, rArm: { swing: 0.05, out: 0.2, elbow: 0.6 } },
    ],
  },
};

/** The sombrero's lift: the sport's own dab under a ball off the grass, with the standing foot under him (the ball
 *  is met well out in front, where the shin leans back from it: a standing foot beside the ball would sit him down). */
const SOMBRERO_KINDS = {
  'sombrero.dab': {
    ...SOCCER_KINDS['lift.laces'],
    plant: { x: 0.08, z: -0.5, yaw: 0, lead: 0.07, hold: 0.2 },
  },
};

/** The sombrero's people: the man it goes over, and the man who did it. */
const SOMBRERO = {
  // the ball goes up over him: his chin follows it until he is looking almost straight up, his trunk leaning back
  // under it and his arms coming out and back as he stops; then his head comes round after it, over the shoulder
  // the attacker goes by, and down again as he turns
  'sombrero.up': {
    over: true,
    rise: 0.12,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: 0, head: 0, headTurn: 0, lean: 0, tilt: 0, lArm: { swing: 0.25, out: 0.3, elbow: 0.8 }, rArm: { swing: 0.25, out: 0.3, elbow: 0.8 } },
      { at: 0.2, head: -0.35, headTurn: 0, lean: -0.08, tilt: 0, lArm: { swing: 0.1, out: 0.36, elbow: 0.8 }, rArm: { swing: 0.1, out: 0.36, elbow: 0.8 } },
      { at: 0.5, head: -0.85, headTurn: 0, lean: -0.24, tilt: 0, lArm: { swing: -0.25, out: 0.42, elbow: 0.75 }, rArm: { swing: -0.25, out: 0.42, elbow: 0.75 } },
      { at: 0.72, head: -0.6, headTurn: -0.55, lean: -0.16, tilt: 0.1, lArm: { swing: 0.15, out: 0.45, elbow: 0.7 }, rArm: { swing: -0.35, out: 0.4, elbow: 0.8 } },
      { at: 1.0, head: -0.2, headTurn: -0.5, lean: 0.02, tilt: 0.14, lArm: { swing: 0.35, out: 0.4, elbow: 0.7 }, rArm: { swing: -0.2, out: 0.36, elbow: 0.8 } },
      { at: 1.35, head: 0, headTurn: -0.1, lean: 0.06, tilt: 0, lArm: { swing: 0.1, out: 0.28, elbow: 0.6 }, rArm: { swing: 0.05, out: 0.28, elbow: 0.6 } },
    ],
  },
  // the man who lifts it: his arms out to his sides as he leans back under the ball, his eyes going up after it
  'sombrero.lift': {
    over: true,
    rise: 0.2,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: -0.12, lArm: { swing: -0.35, out: 0.45, elbow: 0.8 }, rArm: { swing: 0.35, out: 0.5, elbow: 0.8 } },
      { at: 0, lArm: { swing: -0.3, out: 0.6, elbow: 0.6 }, rArm: { swing: 0.25, out: 0.65, elbow: 0.6 } },
      { at: 0.16, lArm: { swing: 0.1, out: 0.6, elbow: 0.6 }, rArm: { swing: -0.1, out: 0.6, elbow: 0.6 } },
      { at: 0.36, lArm: { swing: 0.35, out: 0.35, elbow: 1.0 }, rArm: { swing: -0.35, out: 0.32, elbow: 1.0 } },
    ],
  },
  // beaten: his hands go to his hips and his head drops
  rue: {
    over: true,
    rise: 0.4,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: 0, head: 0, lean: 0, lArm: { swing: 0.1, out: 0.3, elbow: 0.6 }, rArm: { swing: 0.05, out: 0.3, elbow: 0.6 } },
      { at: 0.5, head: 0.12, lean: 0.03, lArm: { swing: -0.12, out: 0.5, elbow: 1.5, twist: 0.5 }, rArm: { swing: -0.12, out: 0.5, elbow: 1.5, twist: 0.5 } },
      { at: 1.2, head: 0.2, lean: 0.04, lArm: { swing: -0.12, out: 0.52, elbow: 1.55, twist: 0.5 }, rArm: { swing: -0.12, out: 0.52, elbow: 1.55, twist: 0.5 } },
    ],
  },
  // he wheels away: the arm on the side he turns to comes up and out, the other out low
  'wheel.away': {
    over: true,
    rise: 0.3,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: 0, lean: 0, lArm: { swing: 0.2, out: 0.3, elbow: 0.9 }, rArm: { swing: -0.2, out: 0.3, elbow: 0.9 } },
      { at: 0.45, lean: -0.06, lArm: { swing: 1.3, out: 0.75, elbow: 0.5 }, rArm: { swing: 0.1, out: 0.6, elbow: 0.6 } },
      { at: 1.1, lean: -0.08, lArm: { swing: 2.1, out: 0.6, elbow: 0.45 }, rArm: { swing: 0.2, out: 0.7, elbow: 0.5 } },
    ],
  },
};

/** The catalogue soccer's tricks are compiled with. */
export const REEL = Object.freeze({
  kinds: Object.freeze({ ...SOCCER_KINDS, ...KEEPER.kinds, ...DEFEND.kinds, ...ROULETTE, ...SOMBRERO_KINDS }),
  reactions: Object.freeze({
    ...REACTIONS,
    ...KEEPER.reactions,
    ...DEFEND.reactions,
    ...FLAIR,
    ...BEATEN,
    ...SOMBRERO,
  }),
  acts: Object.freeze({ ...KEEPER.acts, ...DEFEND.acts }),
});
