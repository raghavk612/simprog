// What a body does when it is hit, misses, or leaves its feet: a stumble back and a fall onto the seat, a dive, a
// fall to the side, a keeper's dive, and getting up. Each is a chain a blow travels through: the part that is struck
// goes first, the head whips a moment later, the hips keep their own way and then are driven off it, the feet take
// catch-steps that are real steps (planted where they land), the hands and the seat reach the turf together, the
// body rocks, slides to a stop and settles. While a foot bears his weight his hips do not pitch: the lean is the
// spine's and the knees', and he tips as a whole only once he is on the turf. Nothing turns half a turn in the air.
//
//   reaction = {
//     travel: [[seconds, metres, speed?], ...],   // how far the blow has driven him along its way since it landed
//     slide: { from, mu },                // then, on the turf: let go at the speed he has and slowed by the grass
//     steps: [{ side, t: [lands, leaves], lead, wide, bears }],   // catch-steps: metres beyond his hips along the
//                                         // push as the step is half over, and to his left; `bears`: it carries him
//                                         // only until then, and stays on its spot after (never, if before it lands)
//     air: [from, to], heights: [y0, y1], // seconds he is off the ground (a dive): his hips fall as a thrown body's
//     over: true, legs: [from, to],       // laid over what he is doing; and between these seconds his legs are its
//                                         // keys' (a man in the air over a hurdle: no foot of his is on the turf then)
//     off: seconds,                       // his feet stop carrying him (else: as he leaves the ground, or a moment
//                                         // before he is down); `legs`: his legs are the keys' from here (else: off)
//     down: seconds,                      // from here he is on the turf, laid on it
//     plants: [{ limb, t, at, ... }],     // what of him is put on the turf, and where (./plant.js)
//     lands: ['Shin', 'Hand', 'chest'],   // the order his parts reach the turf in, each a pattern of part names
//                                         // (./rig.js CAPSULES): what ./checkReact.js holds the fall to
//     keys: [{ at, height, lean, ..., pelvis: { pitch, yaw, roll }, lArm, rArm, lLeg, rLeg }],   // the whole body
//   }                                     // (height: metres, or [metres, metres a second] where he is falling)
//
// written for a blow from straight ahead of him (he goes back along his own -z), or, for the sideways ones, to his
// left; `mirror` in a script's react sees it the other way round. A fall that has a side to it (`struck`: the
// shoulder that is hit goes back first, and he ends up looking after whoever hit him) is written for a blow from
// his front right and is seen in a mirror by itself when he is driven the other way (./actor.js). The figures are
// the locomotion and football references' (docs/sport-motion/README.md).
//
// A channel that any key of a reaction sets is set from its first key on (at none, where that key does not say): a
// curve holds its first value before its first point, so a turn of the head written only into the last key would
// otherwise be there from the blow.
import { FOOT_BIT, arcHeight, feetOffTurf, restOnTurf, slideFar, slideLasts, TURF_MU } from './body.js';
import {
  CHANNELS,
  curveAt,
  curveSlopeAt,
  inForce,
  makeCurve,
  makeTrack,
  trackInto,
  trackValue,
} from './clips.js';
import { REST_HEIGHT, plantedAt } from './gait.js';
import { armsOffTurf, makePlants, plantFeet, plantHands } from './plant.js';
import { heightOf, mixPartInto, newPose, pelvisInto } from './pose.js';
import { newStance } from './steps.js';
import { clamp, smooth, wrapAngle } from './vec.js';

/** One reaction gives way to the next over this long (a man who has fallen gets up). */
export const HANDOVER_S = 0.14;
const ONSET_S = 0.07; // a blow takes him over within this long
const OWN_HEIGHT_S = [0.15, 0.3]; // his hips are the chain's own from this long after it takes him, over this long
const OWN_TRUNK_S = 0.2; // and his trunk's lean and turn within this long
const HEAD_LAGS_S = [0.05, 0.06]; // his head stays where it was this long after a blow, then catches up over this long
const LAND_EASE_S = 0.1; // the last of his way down onto the turf, from the moment the chain has him down
const CARRY_S = 0.18; // and the way he was going dies away about this fast
const PATH_STEP_S = 0.025;
const TURNS_S = 0.45, // a blow that drives him back at a slant has turned him to it within this long
  MOST_TURN = 0.9; // radians, at the most

/** The reactions, by name. */
export const REACTIONS = Object.freeze({
  // the default backward fall (a stiff arm on the chest plate or the pad, a hard shove), for a blow from his front
  // right: the struck shoulder is driven back and his trunk stood up while his hips are still going the way he was;
  // his head lags, then whips; he takes three catch-steps, each landing less far behind his hips than the last,
  // until his feet are ahead of him and carry nothing; he sits down behind his heels, his hands reaching the turf a
  // moment before his seat; rocks onto his shoulder blades with his legs coming up, slides, and ends propped on an
  // elbow, looking after the runner
  fallBack: {
    struck: 'right',
    // prettier-ignore
    // (the blow is above his middle: it turns his trunk back before it has moved his hips at all)
    // prettier-ignore
    travel: [[0, 0, 0], [0.12, 0.03], [0.2, 0.15], [0.3, 0.46], [0.4, 0.78], [0.5, 1.05], [0.6, 1.27, 2]],
    slide: { from: 0.6, mu: TURF_MU },
    // prettier-ignore
    steps: [
      { side: 'r', t: [0.1, 0.22], lead: 0.225, wide: -0.16 },
      { side: 'l', t: [0.21, 0.34], lead: 0.12, wide: 0.2 },
      { side: 'r', t: [0.33, 0.46], lead: -0.295, wide: -0.24 },
    ],
    off: 0.46,
    down: 0.58,
    lands: ['Hand|Fore', 'pelvis', 'chest'],
    // prettier-ignore
    plants: [
      // his feet carry nothing now: each heel stays dug in where it last stepped, and his seat goes down well
      // behind the two of them, his legs out in front of him (were his feet under him as he sat, his hips would
      // fold further than the model's seat stretches)
      { limb: 'lFoot', t: [0.34, 0.64], at: 'step', reach: 0, toes: 0.3, tips: 0.2 },
      { limb: 'rFoot', t: [0.46, 0.64], at: 'step', reach: 0, toes: 0.3, tips: 0.14 },
      // his hands reach the turf a moment before his seat, beside his hips and ahead of his shoulders (a hand
      // under the shoulders of a trunk already leaning back takes the shoulder further back than one goes); his
      // trunk comes down between them, the elbows giving out to the sides, until his arms lie along the turf as
      // his back lands; then they slide with him
      { limb: 'lHand', t: [0.55, 1.3], at: [0.5, -0.1], rides: 0.72, pole: [0.3, 0.1, -0.95] },
      { limb: 'rHand', t: [0.55, 1.5], at: [-0.5, -0.1], rides: 0.72, pole: [0.3, 0.1, -0.95] },
      // his heels come down again, knees bent
      { limb: 'rFoot', t: [1.02, 99], at: [-0.2, 0.62], reach: 0.2, toes: 0.12 },
      { limb: 'lFoot', t: [1.06, 99], at: [0.18, 0.55], reach: 0.2, toes: 0.12 },
      // and he props himself on the elbow of the side the runner went by on (that hand slides round to lie ahead
      // of it), the other hand on the turf by his ribs
      { limb: 'rHand', t: [1.55, 99], at: [-0.5, 0.1], pole: [0.3, -0.95, 0], prop: true, reach: 0.35, lift: 0 },
      { limb: 'lHand', t: [1.6, 99], at: [0.22, -0.12], reach: 0.3, lift: 0.08, pole: [0.9, 0.15, -0.35] },
    ],
    // prettier-ignore
    keys: [
      // the blow: he was leaning in to wrap
      { at: 0, height: 0.9, lean: 0.5, twist: 0, tilt: 0, head: -0.25, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: 0 }, lArm: { swing: 0.95, out: 0.6, elbow: 1.0 }, rArm: { swing: 0.95, out: 0.6, elbow: 1.0 } },
      // the struck shoulder is driven back and his trunk stood up; his head has not caught up (the chin is thrown
      // forward), and his arms are still out in front of him, reaching for the runner
      { at: 0.08, height: 0.92, lean: -0.08, twist: -0.36, tilt: 0.05, head: 0.26, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: 0 }, lArm: { swing: 1.3, out: 0.55, elbow: 0.6 }, rArm: { swing: 1.15, out: 0.65, elbow: 0.75 } },
      // his head whips back; the struck arm is thrown back with its shoulder, the other up and out; the first step
      // is down
      { at: 0.2, height: 0.84, lean: -0.42, twist: -0.4, tilt: 0.04, head: -0.32, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: 0 }, lArm: { swing: 1.15, out: 0.95, elbow: 0.5 }, rArm: { swing: 0.35, out: 0.95, elbow: 0.7 } },
      // falling behind his feet: his knees fold, his chin tucks, his arms reach back and down
      { at: 0.36, height: 0.64, lean: -0.62, twist: -0.12, tilt: 0, head: 0.3, headTurn: 0, headTilt: 0, pelvis: { pitch: -0.06, yaw: 0, roll: 0 }, lArm: { swing: -0.4, out: 0.62, elbow: 0.4 }, rArm: { swing: -0.6, out: 0.6, elbow: 0.35 } },
      // the last step leaves him: he is sitting down behind his feet
      { at: 0.46, height: 0.42, lean: -0.6, twist: -0.05, tilt: 0, head: 0.4, headTurn: 0, headTilt: 0, pelvis: { pitch: -0.14, yaw: 0, roll: 0 }, lArm: { swing: -0.75, out: 0.62, elbow: 0.45 }, rArm: { swing: -0.8, out: 0.62, elbow: 0.45 } },
      // his seat reaches the turf, at the speed it was falling: his hips have tipped back under him as he sat
      // (his feet carry nothing now), which is most of how far back his trunk is
      { at: 0.58, height: [0.175, -2.4], lean: -0.12, twist: 0, tilt: 0, head: 0.5, headTurn: 0, headTilt: 0, pelvis: { pitch: -0.83, yaw: 0, roll: 0 }, lArm: { swing: -0.9, out: 0.6, elbow: 0.7 }, rArm: { swing: -0.9, out: 0.6, elbow: 0.7 }, lLeg: { hip: 1.3, knee: 1.75, out: 0.14 }, rLeg: { hip: 1.25, knee: 1.6, out: 0.16 } },
      // (from here he lies where the turf has him)
      { at: 0.66, height: 0 },
      // the rock onto his shoulder blades: his arms out from his sides on the turf, his legs coming up, his head
      // held off it
      { at: 0.82, lean: -0.1, twist: 0, tilt: 0, head: 0.55, headTurn: 0, headTilt: 0, pelvis: { pitch: -1.45, yaw: 0, roll: 0 }, lArm: { swing: -0.2, out: 0.8, elbow: 0.25 }, rArm: { swing: -0.2, out: 0.8, elbow: 0.25 }, lLeg: { hip: 1.2, knee: 1.3, out: 0.18 }, rLeg: { hip: 1.05, knee: 1.2, out: 0.18 } },
      // his legs come down, knees bent; he curls up off the turf to look
      { at: 1.12, lean: 0.02, twist: -0.1, tilt: 0, head: 0.45, headTurn: -0.4, headTilt: 0, pelvis: { pitch: -1.25, yaw: 0, roll: 0.1 }, lArm: { swing: -0.25, out: 0.75, elbow: 0.4 }, rArm: { swing: -0.3, out: 0.7, elbow: 0.5 }, lLeg: { hip: 1.0, knee: 1.7, out: 0.22 }, rLeg: { hip: 0.9, knee: 1.55, out: 0.2 } },
      // settled: rolled towards the runner, propped on that elbow, looking after him
      { at: 1.7, lean: 0.12, twist: -0.35, tilt: 0, head: 0.25, headTurn: -0.75, headTilt: 0, pelvis: { pitch: -1.18, yaw: 0, roll: 0.42 }, lArm: { swing: -1.18, out: 0.46, elbow: 1.56, twist: -0.6, roll: 0.82 }, rArm: { swing: -0.97, out: 0.93, elbow: 1.49, twist: 0.09, roll: 1.06 }, lLeg: { hip: 1.06, knee: 1.67, out: -0.08, twist: 0.28, ankle: -0.45 }, rLeg: { hip: 1.22, knee: 1.69, out: 0.3, twist: -0.52, ankle: -0.5 } },
    ],
  },
  // a hand on the top of the helmet or the shoulders, pushing down: his head and neck go first, his knees buckle
  // and he drops where he stands: onto his knees, then his hands, then his chest, with little travel back
  drivenDown: {
    // (he does not go back: his hips go on a little, over his feet, as his knees come down ahead of them)
    // prettier-ignore
    travel: [[0, 0, 0], [0.14, -0.1], [0.26, -0.26], [0.5, -0.4, 0]],
    steps: [],
    off: 0.12,
    down: 0.26,
    lands: ['Shin', 'Hand', 'chest'],
    // prettier-ignore
    plants: [
      // his hands reach the turf in front of his knees, and his chest comes down between them, the elbows giving
      // out to the sides until his forearms lie flat
      { limb: 'lHand', t: [0.38, 99], at: [0.27, 0.62], rides: 0.48, prop: true, pole: [0.85, 0.1, -0.5], lift: 0.25 },
      { limb: 'rHand', t: [0.4, 99], at: [-0.27, 0.6], rides: 0.48, prop: true, pole: [0.85, 0.1, -0.5], lift: 0.25 },
    ],
    // prettier-ignore
    keys: [
      { at: 0, height: 0.9, lean: 0.5, twist: 0, tilt: 0, head: 0.1, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: 0 }, lArm: { swing: 1.0, out: 0.4, elbow: 0.8 }, rArm: { swing: 1.0, out: 0.4, elbow: 0.8 } },
      // his head is driven down, and his shoulders after it
      { at: 0.1, height: 0.72, lean: 0.7, twist: 0, tilt: 0, head: 0.45, headTurn: 0, headTilt: 0, pelvis: { pitch: 0.08, yaw: 0, roll: 0 }, lArm: { swing: 1.2, out: 0.5, elbow: 0.7 }, rArm: { swing: 1.2, out: 0.5, elbow: 0.7 } },
      // his knees are down: he is falling on over them, his hands going out for the turf
      { at: 0.26, height: 0.44, lean: 0.62, twist: 0, tilt: 0, head: 0.25, headTurn: 0, headTilt: 0, pelvis: { pitch: 0.45, yaw: 0, roll: 0 }, lArm: { swing: 1.75, out: 0.4, elbow: 0.5 }, rArm: { swing: 1.75, out: 0.4, elbow: 0.5 }, lLeg: { hip: 0.75, knee: 1.9, out: 0.15, ankle: -0.7 }, rLeg: { hip: 0.7, knee: 1.85, out: 0.15, ankle: -0.7 } },
      // his hands take it, then his chest reaches the turf: his head turns aside
      { at: 0.5, height: 0.16, lean: 0.3, twist: 0, tilt: 0, head: -0.45, headTurn: 0.4, headTilt: 0, pelvis: { pitch: 1.15, yaw: 0, roll: 0 }, lArm: { swing: 2.2, out: 0.6, elbow: 1.2 }, rArm: { swing: 2.2, out: 0.6, elbow: 1.2 }, lLeg: { hip: 0.25, knee: 0.8, out: 0.15, ankle: -0.7 }, rLeg: { hip: 0.2, knee: 0.7, out: 0.15, ankle: -0.7 } },
      { at: 0.8, height: 0, lean: 0.08, twist: 0, tilt: 0, head: -0.6, headTurn: 0.65, headTilt: 0, pelvis: { pitch: 1.5, yaw: 0, roll: 0 }, lArm: { swing: 2.3, out: 0.7, elbow: 1.3 }, rArm: { swing: 2.2, out: 0.7, elbow: 1.2 }, lLeg: { hip: 0.02, knee: 0.35, out: 0.15, ankle: -0.6 }, rLeg: { hip: 0, knee: 0.28, out: 0.12, ankle: -0.6 } },
      { at: 1.1, lean: -0.05, twist: 0, tilt: 0, head: -0.55, headTurn: 0.7, headTilt: 0, pelvis: { pitch: 1.55, yaw: 0, roll: 0 }, lArm: { swing: 2.3, out: 0.7, elbow: 1.3 }, rArm: { swing: 2.2, out: 0.7, elbow: 1.2 }, lLeg: { hip: -0.02, knee: 0.3, out: 0.16, ankle: -0.6 }, rLeg: { hip: -0.04, knee: 0.16, out: 0.14, ankle: -0.6 } },
    ],
  },
  // a forward dive (a diving tackle that misses, a man thrown forward): he leaves his feet, flies with his head up
  // and his arms reaching, lands hands and forearms first, then chest and thighs, slides and lies
  diveForward: {
    travel: null, // he goes on as he was going: his own speed carries him
    slide: { from: 0.42, mu: 0.8 }, // a diving body digs in
    steps: [],
    air: [0.04, 0.42],
    heights: [null, 0.26], // his hips as he leaves the ground (where they are) and as he lands
    down: 0.42,
    lands: ['Hand|Fore', 'chest'],
    // prettier-ignore
    keys: [
      // (he leaves the turf upright, as he ran, and turns over in the air at the one rate his last push gave him,
      // about 3.4 rad/s: his chest comes down ahead of his hips and his feet trail low behind. Written leaning
      // from its first key, the chain snapped him level in a twelfth of a second and he fell flat from hip height)
      { at: 0, lean: 0.14, head: -0.1, pelvis: { pitch: 0 }, lArm: { swing: 1.3, out: 0.3, elbow: 0.8 }, rArm: { swing: 1.3, out: 0.3, elbow: 0.8 }, lLeg: { hip: 0.5, knee: 0.9, out: 0.08 }, rLeg: { hip: -0.3, knee: 0.4, out: 0.08 } },
      { at: 0.14, lean: 0.22, head: -0.35, pelvis: { pitch: 0.42 }, lArm: { swing: 2.05, out: 0.3, elbow: 0.45 }, rArm: { swing: 2.05, out: 0.3, elbow: 0.45 }, lLeg: { hip: 0.05, knee: 0.5, out: 0.1 }, rLeg: { hip: -0.3, knee: 0.3, out: 0.1 } },
      { at: 0.28, lean: 0.18, head: -0.58, pelvis: { pitch: 0.92 }, lArm: { swing: 2.4, out: 0.3, elbow: 0.25 }, rArm: { swing: 2.4, out: 0.3, elbow: 0.25 }, lLeg: { hip: -0.2, knee: 0.3, out: 0.1 }, rLeg: { hip: -0.3, knee: 0.25, out: 0.1 } },
      { at: 0.42, lean: 0.12, head: -0.72, pelvis: { pitch: 1.44 }, lArm: { swing: 2.35, out: 0.4, elbow: 0.55 }, rArm: { swing: 2.35, out: 0.4, elbow: 0.55 }, lLeg: { hip: -0.12, knee: 0.2, out: 0.12 }, rLeg: { hip: -0.16, knee: 0.16, out: 0.12 } },
      { at: 0.5, lean: 0.1, head: -0.7, pelvis: { pitch: 1.5 }, lArm: { swing: 2.35, out: 0.5, elbow: 0.95 }, rArm: { swing: 2.35, out: 0.5, elbow: 0.95 }, lLeg: { hip: -0.05, knee: 0.3, out: 0.14 }, rLeg: { hip: -0.08, knee: 0.22, out: 0.14 } },
      { at: 0.9, lean: -0.02, head: -0.6, headTurn: 0.4, pelvis: { pitch: 1.54 }, lArm: { swing: 2.3, out: 0.6, elbow: 1.05 }, rArm: { swing: 2.2, out: 0.65, elbow: 0.9 }, lLeg: { hip: -0.02, knee: 0.4, out: 0.16 }, rLeg: { hip: -0.05, knee: 0.18, out: 0.14 } },
      { at: 1.5, lean: -0.05, head: -0.5, headTurn: 0.7, pelvis: { pitch: 1.55 }, lArm: { swing: 2.3, out: 0.7, elbow: 1.3 }, rArm: { swing: 2.2, out: 0.7, elbow: 1.2 }, lLeg: { hip: -0.02, knee: 0.3, out: 0.16 }, rLeg: { hip: -0.04, knee: 0.16, out: 0.14 } },
    ],
  },
  // a fall to his left: his legs give and he goes down onto the outside of his thigh, then his hip, his trunk
  // still well up; then his side and his arm come down together, the arm out from his body, his head held up
  // towards the upper shoulder
  fallSide: {
    sideways: true,
    // prettier-ignore
    travel: [[0, 0, 0], [0.15, 0.3], [0.35, 0.75], [0.5, 0.95, 1]],
    slide: { from: 0.5, mu: TURF_MU },
    steps: [{ side: 'l', t: [0.1, 0.3], lead: 0, wide: 0.1 }],
    off: 0.3,
    down: 0.44,
    // prettier-ignore
    plants: [
      // his under arm slaps down out from his body as his hip lands, and his trunk comes down onto it
      { limb: 'lHand', t: [0.48, 99], at: [0.22, 0.46], rides: 0.48, lift: 0.25, pole: [-0.2, 0, -1] },
    ],
    // prettier-ignore
    keys: [
      { at: 0, height: 0.92, lean: 0.2, twist: 0, tilt: 0, head: 0, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: 0 }, lArm: { swing: 0.4, out: 0.5, elbow: 0.6 }, rArm: { swing: 0.5, out: 0.6, elbow: 0.6 } },
      { at: 0.15, height: 0.8, lean: 0.15, twist: 0, tilt: -0.22, head: 0.1, headTurn: 0, headTilt: 0.1, pelvis: { pitch: 0, yaw: 0, roll: -0.1 }, lArm: { swing: 0.2, out: 1.1, elbow: 0.4 }, rArm: { swing: 0.8, out: 1.0, elbow: 0.5 } },
      // his legs have given: he is sitting down sideways, his under arm reaching for the turf
      { at: 0.3, height: 0.56, lean: 0.15, twist: 0, tilt: -0.1, head: 0.1, headTurn: 0, headTilt: 0.2, pelvis: { pitch: 0, yaw: 0, roll: -0.22 }, lArm: { swing: 0.3, out: 0.9, elbow: 0.5 }, rArm: { swing: 0.9, out: 0.9, elbow: 0.6 } },
      // the outside of his thigh, then his hip, at the speed he was falling: his trunk not half way over, his under
      // leg folded out in front of him on the turf
      { at: 0.44, height: [0.24, -2.6], lean: 0.12, twist: 0, tilt: 0.1, head: 0.1, headTurn: 0, headTilt: 0.35, pelvis: { pitch: -0.1, yaw: 0, roll: -0.65 }, lArm: { swing: 0.4, out: 0.8, elbow: 0.5 }, rArm: { swing: 0.9, out: 0.7, elbow: 0.8 }, lLeg: { hip: 1.4, knee: 1.0, out: -0.2, twist: 0.5 }, rLeg: { hip: 0.9, knee: 1.3, out: 0.1 } },
      { at: 0.52, height: 0 },
      // his side and his arm come down
      { at: 0.7, lean: 0.1, twist: 0, tilt: 0.05, head: 0.05, headTurn: 0, headTilt: 0.45, pelvis: { pitch: 0.05, yaw: 0, roll: -1.45 }, lArm: { swing: 0.6, out: 0.9, elbow: 0.7 }, rArm: { swing: 0.5, out: 0.25, elbow: 0.9 }, lLeg: { hip: 1.4, knee: 1.8, out: 0.05, twist: 0.1 }, rLeg: { hip: 0.8, knee: 1.1, out: 0.1 } },
      { at: 1.3, lean: 0.12, twist: 0, tilt: 0.05, head: 0.05, headTurn: 0.4, headTilt: 0.4, pelvis: { pitch: 0.1, yaw: 0, roll: -1.5 }, lArm: { swing: 0.4, out: 0.01, elbow: 1.18, roll: 1.2 }, rArm: { swing: 0.25, out: 0.14, elbow: 0.8 }, lLeg: { hip: 1.3, knee: 1.9, out: 0.1, twist: 0 }, rLeg: { hip: 0.7, knee: 1.0, out: 0.1 } },
    ],
  },
  // a keeper's dive to his left for a low ball: a power step, the push off the near foot, the top hand leading;
  // (both hands go out to a low ball); he comes down short of flat, feet end low, so the side of his shin and his
  // thigh take the turf first, then his hip, then the side of his trunk and his under forearm, never with a leg
  // under him
  keeperDive: {
    sideways: true,
    // prettier-ignore
    travel: [[-0.3, 0, 0], [-0.12, 0.2], [0, 0.45], [0.25, 1.15], [0.45, 1.5, 1.4]],
    slide: { from: 0.45, mu: TURF_MU },
    steps: [{ side: 'l', t: [-0.2, 0.02], lead: 0.28, wide: 0 }],
    air: [0.04, 0.4],
    heights: [0.7, 0.36],
    down: 0.4,
    lands: ['Thigh|Shin', 'Fore'],
    // prettier-ignore
    plants: [
      // his under forearm comes down along the turf past his head as his side lands, the top hand in front of him
      { limb: 'lHand', t: [0.7, 99], at: [1.0, 0.14], rides: 0.7, prop: true, pole: [0.2, -0.9, -0.4], reach: 0.14, lift: 0 },
      { limb: 'rHand', t: [0.78, 99], at: [0.74, 0.36], rides: 0.78, reach: 0.25, lift: 0.1 },
    ],
    // prettier-ignore
    keys: [
      { at: -0.3, height: 0.86, lean: 0.4, twist: 0, tilt: 0, head: -0.3, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: 0 }, lArm: { swing: 0.55, out: 0.6, elbow: 0.9 }, rArm: { swing: 0.55, out: 0.6, elbow: 0.9 } },
      { at: -0.1, height: 0.76, lean: 0.4, twist: 0, tilt: -0.25, head: -0.25, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: -0.18 }, lArm: { swing: 0.5, out: 1.0, elbow: 0.7 }, rArm: { swing: 0.9, out: 0.5, elbow: 0.9 } },
      { at: 0.04, height: 0.7, lean: 0.3, twist: 0, tilt: -0.3, head: -0.2, headTurn: 0, headTilt: 0.1, pelvis: { pitch: 0.05, yaw: 0, roll: -0.6 }, lArm: { swing: 0.6, out: 1.7, elbow: 0.4 }, rArm: { swing: 1.7, out: 0.4, elbow: 0.6 }, lLeg: { hip: 0.5, knee: 0.9, out: 0.4 }, rLeg: { hip: 0.1, knee: 0.3, out: 0.1 } },
      // laid out in the air, his legs trailing low
      { at: 0.24, lean: 0.15, twist: 0, tilt: -0.08, head: -0.15, headTurn: 0, headTilt: 0.3, pelvis: { pitch: 0.08, yaw: 0, roll: -1.05 }, lArm: { swing: 0.5, out: 2.5, elbow: 0.15 }, rArm: { swing: 2.3, out: 0, elbow: 0.25 }, lLeg: { hip: 0.25, knee: 0.4, out: 0.1 }, rLeg: { hip: 0.35, knee: 0.6, out: 0.25 } },
      // the side of his under foot and shin meet the turf: his trunk is still off it, bent up away from it
      { at: 0.4, lean: 0.12, twist: 0, tilt: 0.12, head: -0.1, headTurn: 0, headTilt: 0.4, pelvis: { pitch: 0.1, yaw: 0, roll: -1.25 }, lArm: { swing: 0.6, out: 2.85, elbow: 0.2 }, rArm: { swing: 2.3, out: 0.05, elbow: 0.4 }, lLeg: { hip: 0.25, knee: 0.35, out: 0 }, rLeg: { hip: 0.6, knee: 0.9, out: 0.25 } },
      // his thigh, then his hip
      { at: 0.48, lean: 0.12, twist: 0, tilt: 0.1, head: -0.05, headTurn: 0, headTilt: 0.4, pelvis: { pitch: 0.1, yaw: 0, roll: -1.48 }, lArm: { swing: 0.65, out: 2.85, elbow: 0.25 }, rArm: { swing: 2.2, out: 0.1, elbow: 0.5 }, lLeg: { hip: 0.3, knee: 0.45, out: 0 }, rLeg: { hip: 0.5, knee: 0.85, out: 0.22 } },
      // then his side, and his under arm along the turf
      { at: 0.6, lean: 0.12, twist: 0, tilt: 0.03, head: 0, headTurn: 0, headTilt: 0.4, pelvis: { pitch: 0.12, yaw: 0, roll: -1.52 }, lArm: { swing: 0.65, out: 2.8, elbow: 0.35 }, rArm: { swing: 2.0, out: 0.2, elbow: 0.8 }, lLeg: { hip: 0.45, knee: 0.7, out: 0.05 }, rLeg: { hip: 0.4, knee: 0.75, out: 0.2 } },
      { at: 0.72, lean: 0.12, twist: 0, tilt: 0, head: 0, headTurn: 0, headTilt: 0.4, pelvis: { pitch: 0.12, yaw: 0, roll: -1.52 }, lArm: { swing: 0.65, out: 2.7, elbow: 0.5 }, rArm: { swing: 2.0, out: 0.5, elbow: 0.9 }, lLeg: { hip: 0.5, knee: 0.8, out: 0.05 }, rLeg: { hip: 0.38, knee: 0.72, out: 0.2 } },
      { at: 1.2, lean: 0.14, twist: 0, tilt: 0, head: 0, headTurn: 0.3, headTilt: 0.35, pelvis: { pitch: 0.12, yaw: 0, roll: -1.5 }, lArm: { swing: 0.7, out: 2.0, elbow: 0.8 }, rArm: { swing: 1.4, out: 0.5, elbow: 1.1 }, lLeg: { hip: 0.6, knee: 1.0, out: 0.05 }, rLeg: { hip: 0.35, knee: 0.7, out: 0.2 } },
    ],
  },
  // a tackler who has committed, over his last strides before a blow (its time is the blow's): his hips drop, his
  // chest goes in, his eyes stay up on the runner's near hip and his arms come forward to wrap. What hits him then
  // (fallBack, drivenDown) takes him from here
  commit: {
    over: true,
    rise: 0.3,
    takes: ['lArm', 'rArm'],
    // prettier-ignore
    keys: [
      { at: -0.42, lean: 0.38, head: -0.28, pelvis: { drop: 0.07 }, lArm: { swing: 0.8, out: 0.5, elbow: 1.1 }, rArm: { swing: 0.8, out: 0.5, elbow: 1.1 } },
      { at: 0, lean: 0.45, head: -0.3, pelvis: { drop: 0.09 }, lArm: { swing: 0.95, out: 0.6, elbow: 1.0 }, rArm: { swing: 0.95, out: 0.6, elbow: 1.0 } },
    ],
  },
  // bumped but not felled: the trunk goes away from the bump for a step or two, the arms out
  bumped: {
    over: true, // laid over what he is doing: he keeps his own feet and his own way
    // prettier-ignore
    keys: [
      { at: 0, lean: 0, tilt: 0 },
      { at: 0.1, lean: -0.12, tilt: 0.24, head: 0.1, lArm: { out: 0.4 }, rArm: { out: 0.45 } },
      { at: 0.3, lean: -0.05, tilt: 0.14, head: 0, lArm: { out: 0.3 }, rArm: { out: 0.3 } },
      { at: 0.55, lean: 0, tilt: 0, head: 0, lArm: { out: 0 }, rArm: { out: 0 } },
    ],
  },
});
/** Getting up, by the way he lies: each begins as the fall of that name ends. */
export const GET_UPS = Object.freeze({
  'getUp.back': {
    upAt: 1.05,
    // prettier-ignore
    keys: [
      { at: 0, height: 0.2, lean: 0.12, twist: -0.35, tilt: 0, head: 0.25, headTurn: -0.75, headTilt: 0, pelvis: { pitch: -1.18, yaw: 0, roll: 0.42 }, lArm: { swing: -1.18, out: 0.46, elbow: 1.56, twist: -0.6, roll: 0.82 }, rArm: { swing: -0.97, out: 0.93, elbow: 1.49, twist: 0.09, roll: 1.06 }, lLeg: { hip: 1.06, knee: 1.67, out: -0.08, twist: 0.28, ankle: -0.45 }, rLeg: { hip: 1.22, knee: 1.69, out: 0.3, twist: -0.52, ankle: -0.5 } },
      // sits up turning, one hand down
      { at: 0.35, height: 0.24, lean: 0.5, twist: 0.4, head: 0.1, headTurn: 0.3, pelvis: { pitch: -0.35, roll: 0.25 }, lArm: { swing: -0.4, out: 0.5, elbow: 0.5 }, rArm: { swing: 0.6, out: 0.3, elbow: 0.9 }, lLeg: { hip: 1.4, knee: 1.9, out: 0.3 }, rLeg: { hip: 1.2, knee: 1.5, out: 0.2 } },
      // onto one knee, one foot planted
      { at: 0.7, height: 0.46, lean: 0.6, twist: 0.2, head: -0.1, headTurn: 0, pelvis: { pitch: 0.1, roll: 0.08 }, lArm: { swing: 0.3, out: 0.4, elbow: 0.8 }, rArm: { swing: 0.6, out: 0.3, elbow: 1.0 }, lLeg: { hip: 0.5, knee: 2.0, out: 0.2 }, rLeg: { hip: 1.5, knee: 1.9, out: 0.2 } },
      // up
      { at: 1.05, height: 0.88, lean: 0.3, twist: 0, head: -0.1, pelvis: { pitch: 0, roll: 0 }, lArm: { swing: 0.2, out: 0.2, elbow: 0.7 }, rArm: { swing: 0.2, out: 0.2, elbow: 0.7 }, lLeg: { hip: 0.3, knee: 0.5, out: 0.12 }, rLeg: { hip: 0.35, knee: 0.55, out: 0.12 } },
      { at: 1.3, height: 0.94, lean: 0.08, twist: 0, head: 0, pelvis: { pitch: 0, roll: 0 }, lArm: { swing: 0.05, out: 0.15, elbow: 0.3 }, rArm: { swing: 0.05, out: 0.15, elbow: 0.3 }, lLeg: { hip: 0.05, knee: 0.1, out: 0.1 }, rLeg: { hip: 0.05, knee: 0.1, out: 0.1 } },
    ],
  },
  'getUp.front': {
    upAt: 0.95,
    // prettier-ignore
    keys: [
      { at: 0, height: 0.2, lean: -0.05, twist: 0, tilt: 0, head: -0.5, headTurn: 0.7, headTilt: 0, pelvis: { pitch: 1.55, yaw: 0, roll: 0 }, lArm: { swing: 2.3, out: 0.7, elbow: 1.3 }, rArm: { swing: 2.2, out: 0.7, elbow: 1.2 }, lLeg: { hip: -0.02, knee: 0.3, out: 0.16 }, rLeg: { hip: -0.04, knee: 0.16, out: 0.14 } },
      // hands under the shoulders, pushes up
      { at: 0.3, height: 0.34, lean: -0.1, head: -0.4, headTurn: 0.2, pelvis: { pitch: 1.25 }, lArm: { swing: 1.5, out: 0.4, elbow: 1.2 }, rArm: { swing: 1.5, out: 0.4, elbow: 1.2 }, lLeg: { hip: 0.1, knee: 0.4, out: 0.16 }, rLeg: { hip: 0.9, knee: 1.9, out: 0.2 } },
      // one knee under the hips, one foot planted
      { at: 0.62, height: 0.5, lean: 0.35, head: -0.3, headTurn: 0, pelvis: { pitch: 0.5 }, lArm: { swing: 1.0, out: 0.3, elbow: 0.5 }, rArm: { swing: 1.0, out: 0.3, elbow: 0.5 }, lLeg: { hip: 0.6, knee: 2.0, out: 0.16 }, rLeg: { hip: 1.5, knee: 1.9, out: 0.2 } },
      { at: 0.95, height: 0.88, lean: 0.3, head: -0.1, pelvis: { pitch: 0 }, lArm: { swing: 0.2, out: 0.2, elbow: 0.7 }, rArm: { swing: 0.2, out: 0.2, elbow: 0.7 }, lLeg: { hip: 0.3, knee: 0.5, out: 0.12 }, rLeg: { hip: 0.35, knee: 0.55, out: 0.12 } },
      { at: 1.2, height: 0.94, lean: 0.08, head: 0, pelvis: { pitch: 0 }, lArm: { swing: 0.05, out: 0.15, elbow: 0.3 }, rArm: { swing: 0.05, out: 0.15, elbow: 0.3 }, lLeg: { hip: 0.05, knee: 0.1, out: 0.1 }, rLeg: { hip: 0.05, knee: 0.1, out: 0.1 } },
    ],
  },
  'getUp.side': {
    upAt: 1.0,
    // prettier-ignore
    keys: [
      { at: 0, height: 0.2, lean: 0.12, twist: 0, tilt: 0.05, head: 0.05, headTurn: 0.4, headTilt: 0.4, pelvis: { pitch: 0.1, yaw: 0, roll: -1.5 }, lArm: { swing: 0.4, out: 0.01, elbow: 1.18, roll: 1.2 }, rArm: { swing: 0.25, out: 0.14, elbow: 0.8 }, lLeg: { hip: 1.3, knee: 1.9, out: 0.1, twist: 0 }, rLeg: { hip: 0.7, knee: 1.0, out: 0.1 } },
      // props on the under arm, the top hand down in front of his chest
      { at: 0.32, height: 0.3, lean: 0.3, tilt: 0.25, head: 0, headTilt: 0.2, headTurn: 0.2, pelvis: { pitch: 0.2, roll: -0.9 }, lArm: { swing: 0.5, out: 0.9, elbow: 0.5 }, rArm: { swing: 1.0, out: 0.2, elbow: 0.9 }, lLeg: { hip: 1.1, knee: 1.8, out: 0.1 }, rLeg: { hip: 0.9, knee: 1.5, out: 0.15 } },
      // onto the under knee, the top foot planted
      { at: 0.66, height: 0.48, lean: 0.5, tilt: 0.1, head: -0.1, headTilt: 0, headTurn: 0, pelvis: { pitch: 0.15, roll: -0.2 }, lArm: { swing: 0.4, out: 0.4, elbow: 0.7 }, rArm: { swing: 0.6, out: 0.3, elbow: 0.9 }, lLeg: { hip: 0.5, knee: 2.0, out: 0.16 }, rLeg: { hip: 1.5, knee: 1.9, out: 0.2 } },
      { at: 1.0, height: 0.88, lean: 0.3, tilt: 0, head: -0.1, pelvis: { pitch: 0, roll: 0 }, lArm: { swing: 0.2, out: 0.2, elbow: 0.7 }, rArm: { swing: 0.2, out: 0.2, elbow: 0.7 }, lLeg: { hip: 0.3, knee: 0.5, out: 0.12 }, rLeg: { hip: 0.35, knee: 0.55, out: 0.12 } },
      { at: 1.25, height: 0.94, lean: 0.08, tilt: 0, head: 0, pelvis: { pitch: 0, roll: 0 }, lArm: { swing: 0.05, out: 0.15, elbow: 0.3 }, rArm: { swing: 0.05, out: 0.15, elbow: 0.3 }, lLeg: { hip: 0.05, knee: 0.1, out: 0.1 }, rLeg: { hip: 0.05, knee: 0.1, out: 0.1 } },
    ],
  },
});
/** A tackle or a challenge that meets nothing: when he reacts (seconds after the move, never with it) and what he
 *  then does (names of REACTIONS). */
export const MISSES = Object.freeze({
  onset: [0.19, 0.27],
  fall: 'diveForward',
  reach: 'bumped',
});

const dirOf = heading => [Math.sin(heading), Math.cos(heading)];
const STAYS = [
  [0, 0],
  [1, 0],
];
/**
 * A reaction of an actor made ready: where it takes his hips (waypoints for his path from the blow on), the
 * catch-steps it plants, when his feet leave the turf and when he is down on it. `react` is the script's entry:
 * { t, kind, dir (the way he is driven, a heading on the field; else straight back), mirror }; `at` his root as the
 * reaction takes him ({ x, z, yaw, vx, vz }: at the blow, or at the first of its keys if that is earlier).
 */
export function compileReaction(def, react, at, duration) {
  const t0 = react.t,
    flip = react.mirror ? -1 : 1,
    way = def.sideways ? dirOf(at.yaw + (Math.PI / 2) * flip) : dirOf(react.dir ?? at.yaw + Math.PI),
    left = [Math.cos(at.yaw), -Math.sin(at.yaw)],
    speed = Math.hypot(at.vx, at.vz),
    carried = def.travel === null,
    go = carried ? (speed > 0.5 ? [at.vx / speed, at.vz / speed] : dirOf(at.yaw)) : way,
    s0 = Math.min(0, def.keys[0].at),
    travel = carried ? null : makeCurve(def.travel ?? STAYS),
    from = def.slide?.from ?? Infinity,
    // let go on the turf at the speed he has by then
    v = !def.slide ? 0 : carried ? speed : Math.max(0, curveSlopeAt(travel, from)),
    mu = def.slide?.mu ?? TURF_MU,
    last = Math.max(def.keys.at(-1).at, def.slide ? from + slideLasts(v, mu) : 0) + 0.1,
    // how far along its way the blow has taken him `s` seconds after it
    pushed = s =>
      (carried ? speed * Math.min(s, from) : curveAt(travel, Math.min(s, from))) +
      (s > from ? slideFar(v, s - from, mu) : 0),
    // and how far the way he was going still carries him (a diver goes on as he was: that is his `pushed`)
    // (before it has him he is going as he was)
    drift = s => (carried ? 0 : s <= s0 ? s - s0 : CARRY_S * (1 - Math.exp(-(s - s0) / CARRY_S))),
    whereInto = (s, out) => {
      const d = pushed(s) - pushed(s0),
        k = drift(s);
      out[0] = at.x + go[0] * d + at.vx * k;
      out[1] = at.z + go[1] * d + at.vz * k;
      return out;
    },
    // a man struck and driven back at a slant is turned by the blow as it drives him: the struck shoulder goes
    // back and the rest of him follows it round, until he is going back along his own back and his feet are left
    // in front of him, not out to one side
    turn = def.struck
      ? clamp(wrapAngle(Math.atan2(way[0], way[1]) - Math.PI - at.yaw), -MOST_TURN, MOST_TURN)
      : 0,
    faceAt = s => at.yaw + turn * smooth(s / TURNS_S),
    a = [0, 0],
    b = [0, 0],
    path = [];
  for (let s = s0; s <= last + 1e-9; s += PATH_STEP_S) {
    whereInto(s - 1e-3, a);
    whereInto(s + 1e-3, b);
    path.push({
      t: t0 + s,
      at: whereInto(s, [0, 0]),
      vel: [(b[0] - a[0]) / 2e-3, (b[1] - a[1]) / 2e-3],
      face: faceAt(s),
    });
  }
  path.at(-1).vel = [0, 0];
  path.push({ t: Math.max(duration, t0 + last + 0.1), at: path.at(-1).at, vel: [0, 0], face: faceAt(last) });
  const steps = (def.steps ?? []).map(step => {
    const side = flip < 0 ? (step.side === 'l' ? 'r' : 'l') : step.side,
      stance = newStance(side, t0 + step.t[0], t0 + step.t[1]),
      hips = whereInto((step.t[0] + step.t[1]) / 2, [0, 0]);
    stance.x = hips[0] + way[0] * step.lead + left[0] * step.wide * flip;
    stance.z = hips[1] + way[1] * step.lead + left[1] * step.wide * flip;
    stance.yaw = at.yaw + (side === 'l' ? 0.2 : -0.2);
    stance.rest = true;
    stance.yTD = stance.yMS = stance.yTO = REST_HEIGHT;
    // (a foot may stay on its spot after it has stopped carrying him: a heel dug in ahead of a man sitting down)
    stance.bears = step.bears === undefined ? Infinity : t0 + step.bears;
    return stance;
  });
  return {
    path,
    steps,
    from: t0 + s0,
    off: offAt(def, t0),
    down: def.down === undefined ? undefined : t0 + def.down,
    last: t0 + last,
    up: def.upAt === undefined ? undefined : t0 + def.keys.at(-1).at,
  };
}
// When his feet stop carrying him: as he leaves the ground, or a moment before he is down (a man already down: at once).
const offAt = (def, t0) =>
  def.off !== undefined
    ? t0 + def.off
    : def.air
      ? t0 + def.air[0]
      : def.down !== undefined
        ? t0 + def.down - LEGS_EASE_S
        : def.upAt !== undefined
          ? t0
          : Infinity;

const BODY_ORDER = 5; // a reaction's limbs come before every touch's hands and feet
const OVER_PARTS = ['spine', 'head', 'lArm', 'rArm', 'lLeg', 'rLeg'];
const TRUNK = ['spine', 'head', 'lArm', 'rArm'],
  LEGS = ['lLeg', 'rLeg'],
  LEGS_EASE_S = 0.12,
  LEG_AT_REST = { twist: 0, ankle: 0.15, footRoll: 0 },
  UP_EASE_S = 0.25;
const mirrored = keys =>
  keys.map(key => {
    const out = { ...key, lArm: key.rArm, rArm: key.lArm, lLeg: key.rLeg, rLeg: key.lLeg };
    for (const name of ['twist', 'tilt', 'headTurn', 'headTilt'])
      if (key[name] !== undefined) out[name] = -key[name];
    if (key.pelvis)
      out.pelvis = { ...key.pelvis, yaw: -(key.pelvis.yaw ?? 0), roll: -(key.pelvis.roll ?? 0) };
    for (const limb of ['lArm', 'rArm', 'lLeg', 'rLeg']) if (out[limb] === undefined) delete out[limb];
    return out;
  });
// A reaction's keys with every channel any of them sets set by the first (see the head of this file). One that
// takes him over (`taken`) has all of his trunk, his hips' turn and his arms from its first key on, at none where
// no key says: what it does not say of them is not left as his stride happened to have it when the blow landed (a
// runner's turned shoulders, frozen, under a man lying on his face). The legs are left out: they are the chain's
// only once he is off his feet, and are read from no earlier than their first key.
const OWN = ['twist', 'tilt', 'headTurn', 'headTilt', 'pelvis.pitch', 'pelvis.yaw', 'pelvis.roll'],
  OWN_ARM = ['twist', 'roll'];
function whole(keys, taken) {
  const first = { ...keys[0] },
    fill = name => {
      const dot = name.indexOf('.'),
        limb = dot < 0 ? null : name.slice(0, dot),
        key = dot < 0 ? name : name.slice(dot + 1);
      if (!limb) first[key] ??= 0;
      else if (first[limb]?.[key] === undefined) first[limb] = { ...first[limb], [key]: 0 };
    };
  for (const name of CHANNELS) {
    const dot = name.indexOf('.'),
      limb = dot < 0 ? null : name.slice(0, dot),
      key = dot < 0 ? name : name.slice(dot + 1);
    if (taken && (limb === 'lLeg' || limb === 'rLeg')) continue;
    if (keys.some(k => (limb ? k[limb]?.[key] : k[key]) !== undefined)) fill(name);
  }
  if (taken) {
    OWN.forEach(fill);
    for (const arm of ['lArm', 'rArm']) if (first[arm]) for (const key of OWN_ARM) fill(`${arm}.${key}`);
  }
  return [first, ...keys.slice(1)];
}
/**
 * The layer that poses an actor through a reaction: his trunk, head and arms from the blow on, his hips' height and
 * turn, his legs once he is off his feet, and then all of him laid on the turf. `heightAt(t)` gives his hips' own
 * height at a moment (where a dive leaves from).
 */
export function reactionLayer(def, react, actor, heightAt) {
  const t0 = react.t,
    keys = whole(react.mirror ? mirrored(def.keys) : def.keys, !def.over),
    plants = makePlants(def.plants, t0, !!react.mirror),
    // (a leg the chain has is all the chain's: what it does not say of one is at rest)
    track = makeTrack(
      keys.map(({ height, ...rest }) => ({
        ...rest,
        ...(rest.lLeg ? { lLeg: { ...LEG_AT_REST, ...rest.lLeg } } : null),
        ...(rest.rLeg ? { rLeg: { ...LEG_AT_REST, ...rest.rLeg } } : null),
      })),
    ),
    heights = keys.filter(k => k.height !== undefined),
    // (a height may come with the speed he is falling at)
    height = heights.length ? makeCurve(heights.map(k => [k.at, ...[k.height].flat()])) : null,
    first = heights.length ? [heights[0].height].flat()[0] : 0,
    // (how far what was laid over him had his hips down as this takes him: ./actor.js)
    sunk = react.sunk ?? 0,
    // (a fall: a reaction that takes him over and does not get him up)
    falls = !def.over && def.upAt === undefined,
    down = def.down === undefined ? Infinity : t0 + def.down,
    air = def.air ? [t0 + def.air[0], t0 + def.air[1]] : null,
    from = t0 + keys[0].at,
    end = t0 + keys.at(-1).at,
    // a bump passes, a man who has got up is his own again; a man who is down stays down
    passes = def.over || def.upAt !== undefined,
    to = passes ? end + UP_EASE_S : Infinity,
    off = offAt(def, t0),
    legs = def.legs === undefined ? off : t0 + def.legs,
    up = def.upAt === undefined ? Infinity : t0 + def.upAt,
    pelvis = { pitch: 0, yaw: 0, roll: 0, drop: 0, x: 0, z: 0 },
    turned = newPose(),
    // (what a reaction laid over him adds to: everything it does not take outright)
    added = def.takes ? OVER_PARTS.filter(part => !def.takes.includes(part)) : null;
  let leaves = NaN;
  const layer = {
    def,
    // (how far a reaction laid over him has his hips down at a moment)
    sinksAt: def.over
      ? at =>
          (trackValue(track, 'pelvis.drop', at - t0) ?? 0) *
          inForce(at, from, to, def.rise ?? ONSET_S, UP_EASE_S)
      : null,
    t0: from,
    t1: to,
    order: 40,
    react,
    down,
    hips(fa, t) {
      const s = t - t0;
      if (def.over) {
        // laid over what he is doing: added to it, but for the limbs it takes outright (`takes`)
        const w = inForce(t, from, to, def.rise ?? ONSET_S, UP_EASE_S);
        trackInto(track, s, fa.pose, w, { added: true, pelvis: fa.pelvis, only: added });
        if (def.takes) trackInto(track, s, fa.pose, w, { only: def.takes });
        return;
      }
      const w = passes ? inForce(t, from, to, ONSET_S, UP_EASE_S) : smooth((t - from) / ONSET_S),
        pose = fa.pose;
      fa.reacting = Math.max(fa.reacting, w);
      pelvis.pitch = pelvis.yaw = pelvis.roll = 0;
      const leanWas = pose.lean,
        twistWas = pose.twist,
        tiltWas = pose.tilt,
        headWas = pose.head;
      trackInto(track, s, pose, w, { pelvis, only: TRUNK });
      if (falls) {
        // the chain's trunk is written from its first key's (a tackler leaning in to wrap); the blow finds him as
        // he is, and turns him from there: what is between the two is gone a fifth of a second on
        const own = w * (1 - smooth((t - from) / OWN_TRUNK_S));
        pose.lean += (leanWas - keys[0].lean) * own;
        pose.twist += (twistWas - keys[0].twist) * own;
        pose.tilt += (tiltWas - keys[0].tilt) * own;
        // and his head is the last link: for a moment it stays where it was while his trunk is turned under it
        // (the chin is thrown forward against his chest), and only then goes where the chain whips it
        if (def.struck) {
          const lags = 1 - smooth((t - from - HEAD_LAGS_S[0]) / HEAD_LAGS_S[1]);
          pose.head += (headWas + leanWas - pose.lean - pose.head) * lags * w;
        }
      }
      // his hips: as high as the chain has them (a thrown body's arc while he is in the air), and turned as it says
      const y0 = heightOf(pose);
      let y = height ? curveAt(height, s) : y0;
      // (the chain's heights are written from its first key's; the blow finds him where he is, lower if he had
      // committed or taller if he stood at ease, and nothing lifts him to them: what is between the two is gone
      // by the time he is well on his way)
      if (height && def.upAt === undefined)
        y += (y0 - sunk - first) * (1 - smooth((t - from - OWN_HEIGHT_S[0]) / OWN_HEIGHT_S[1]));
      if (air && def.heights && t >= air[0]) {
        if (Number.isNaN(leaves)) leaves = def.heights[0] ?? heightAt(air[0]);
        y = arcHeight(leaves, def.heights[1], air[1] - air[0], t - air[0]);
      }
      pelvisInto(turned, pelvis.pitch, pelvis.yaw, pelvis.roll);
      turned.height = y;
      mixPartInto(pose, turned, 'pelvis', w);
      // what the layers under this one asked of his hips is not asked of a falling man
      const p = fa.pelvis;
      p.pitch *= 1 - w;
      p.yaw *= 1 - w;
      p.roll *= 1 - w;
      p.drop *= 1 - w;
    },
  };
  // A reaction laid over him may have his legs for a while (`legs: [from, to]`, seconds from its moment: a leap's
  // lead leg and trail leg): they are its keys' between the two, eased in and out, over whatever his stride has
  // them do in the air. It is for legs that are off the turf: a planted foot it took would leave its spot.
  if (def.over && def.legs)
    layer.limbs = (fa, t) => {
      const w = inForce(t, t0 + def.legs[0], t0 + def.legs[1], LEGS_EASE_S, LEGS_EASE_S);
      if (w <= 0) return;
      trackInto(track, t - t0, fa.pose, w, { only: LEGS });
      // a foot it has is kept out of the turf on the boot's own skin (a pointed toe that is laid on the grass is
      // lowest at its cap, not at the corners of its sole); a foot his stride has planted is left where it is
      feetOffTurf(
        fa,
        true,
        (plantedAt(actor.plan, 'l', t) ? FOOT_BIT.l : 0) | (plantedAt(actor.plan, 'r', t) ? FOOT_BIT.r : 0),
      );
    };
  // His limbs and the turf, as a layer of its own that comes before every touch's (./touch.js, ./hands.js): a hand
  // that saves a shot or wraps a runner is put on its mark for his body as it lies, once this has laid it, and not
  // left behind when it does.
  if (!def.over)
    layer.body = {
      t0: from,
      get t1() {
        return layer.t1;
      },
      order: BODY_ORDER,
      limbs(fa, t) {
        // off his feet his legs are the chain's (and his own again as he stands)
        if (t >= legs)
          trackInto(
            track,
            t - t0,
            fa.pose,
            Math.min(smooth((t - legs) / LEGS_EASE_S), passes ? smooth((to - t) / UP_EASE_S) : 1),
            { only: LEGS },
          );
        fa.mode = air && t >= air[0] && t < air[1] ? 'air' : t >= down && t < up ? 'down' : 'up';
        // what is planted gives way as the next reaction takes him (a man getting up), and is put on the turf: his
        // feet first, for his hips as they are
        const hold = passes || !Number.isFinite(layer.t1) ? 1 : smooth((layer.t1 - t) / HANDOVER_S),
          feet = plants.length ? plantFeet(plants, fa, t, hold) : 0,
          lying = fa.mode === 'down' || (t >= off && t < to && def.upAt !== undefined),
          // the turf: once he is down all of him is laid on it, neither in it nor over it (through getting up too: he
          // pushes up off it); from the moment his feet stop carrying him it stops whatever of him reaches it; while
          // they carry him nothing lifts him
          mode = lying ? 'down' : fa.mode === 'up' && t >= off ? 'falling' : fa.mode,
          // (he comes down onto it over a moment: the chain's own heights are not to the centimetre)
          lower = def.upAt === undefined ? smooth((t - down) / LAND_EASE_S) : 1,
          moved = restOnTurf(fa, actor.dims, mode, lower, feet, !passes);
        // (his hips have moved: his feet again, where they were)
        if (moved && feet) plantFeet(plants, fa, t, hold);
        if (mode !== 'up' && !passes) {
          // a man who is going down is never held up on a foot: one the keys leave pointing down into the turf
          // folds away under him, and he is laid on it again for the leg as it then is
          feetOffTurf(fa, true, feet);
          if (restOnTurf(fa, actor.dims, mode, lower, feet, true) && feet) plantFeet(plants, fa, t, hold);
        }
        // then his hands, for his body as it now is; and an arm nothing has planted is never left under the turf
        const hands = plants.length ? plantHands(plants, fa, t, hold) : 0;
        if (t >= off) armsOffTurf(fa, hands);
      },
    };
  return layer;
}
