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
//     steps: [{ side, t: [lands, leaves], lead, wide }],   // catch-steps: metres beyond his hips along the push as
//                                         // the step is half over, and to his left
//     air: [from, to], heights: [y0, y1], // seconds he is off the ground (a dive): his hips fall as a thrown body's
//     down: seconds,                      // from here he is on the turf, laid on it
//     keys: [{ at, height, lean, ..., pelvis: { pitch, yaw, roll }, lArm, rArm, lLeg, rLeg }],   // the whole body
//   }
//
// written for a blow from straight ahead of him (he goes back along his own -z), or, for the sideways ones, to his
// left; `mirror` in a script's react sees it the other way round. The figures are the locomotion and football
// references' (docs/sport-motion/README.md).
import { arcHeight, restOnTurf, slideFar, slideLasts, TURF_MU } from './body.js';
import { curveAt, curveSlopeAt, inForce, makeCurve, makeTrack, trackInto } from './clips.js';
import { REST_HEIGHT } from './gait.js';
import { heightOf, mixPartInto, newPose, pelvisInto } from './pose.js';
import { newStance } from './steps.js';
import { smooth } from './vec.js';

const ONSET_S = 0.07; // a blow takes him over within this long
const LAND_EASE_S = 0.1; // the last of his way down onto the turf, from the moment the chain has him down
const CARRY_S = 0.18; // and the way he was going dies away about this fast
const PATH_STEP_S = 0.025;

/** The reactions, by name. */
export const REACTIONS = Object.freeze({
  // the default backward fall (a stiff arm on the chest plate or the pad, a hard shove): he is driven back, takes
  // two or three catch-steps with his knees folding, sits down with his hands, rocks onto his shoulder blades,
  // slides and props himself up to look after the runner
  fallBack: {
    // prettier-ignore
    travel: [[0, 0, 0], [0.12, 0.12], [0.24, 0.44], [0.38, 0.82], [0.5, 1.08], [0.6, 1.28, 2]],
    slide: { from: 0.6, mu: TURF_MU },
    // prettier-ignore
    steps: [
      { side: 'r', t: [0.11, 0.24], lead: 0.14, wide: -0.17 },
      { side: 'l', t: [0.23, 0.37], lead: 0.11, wide: 0.2 },
      { side: 'r', t: [0.35, 0.52], lead: 0.06, wide: -0.24 },
    ],
    down: 0.56,
    // prettier-ignore
    keys: [
      // the blow: he was leaning in to wrap; the struck shoulder goes back first
      { at: 0, height: 0.9, lean: 0.5, twist: 0, head: -0.25, pelvis: { pitch: 0 }, lArm: { swing: 1.1, out: 0.45, elbow: 0.7 }, rArm: { swing: 1.1, out: 0.45, elbow: 0.7 } },
      // the trunk is stood up and turned; the head has not caught up: the chin is thrown forward
      { at: 0.08, height: 0.92, lean: -0.08, twist: -0.42, head: 0.26, pelvis: { pitch: 0 }, lArm: { swing: 1.45, out: 0.9, elbow: 0.5 }, rArm: { swing: 1.2, out: 1.0, elbow: 0.45 } },
      // the head whips back; the arms fly up and out; the first step is down
      { at: 0.2, height: 0.84, lean: -0.42, twist: -0.3, head: -0.32, pelvis: { pitch: 0 }, lArm: { swing: 0.7, out: 1.2, elbow: 0.35 }, rArm: { swing: 0.5, out: 1.25, elbow: 0.4 } },
      // falling behind his feet: the knees fold, the chin tucks, the arms reach back and down
      { at: 0.36, height: 0.64, lean: -0.64, twist: -0.12, head: 0.3, pelvis: { pitch: -0.06 }, lArm: { swing: -0.55, out: 0.62, elbow: 0.3 }, rArm: { swing: -0.6, out: 0.6, elbow: 0.3 } },
      // the hands and the seat reach the turf together, the elbows bending to take it
      { at: 0.56, height: 0.2, lean: -0.36, twist: 0, head: 0.48, pelvis: { pitch: -0.62 }, lArm: { swing: -0.95, out: 0.5, elbow: 0.75 }, rArm: { swing: -0.95, out: 0.5, elbow: 0.75 }, lLeg: { hip: 1.3, knee: 1.1, out: 0.16 }, rLeg: { hip: 1.2, knee: 1.25, out: 0.16 } },
      // the rock onto the shoulder blades: the arms slap out at 45 degrees, the legs rise, the head stays off the turf
      { at: 0.82, height: 0.2, lean: -0.16, twist: 0, head: 0.55, pelvis: { pitch: -1.3 }, lArm: { swing: -0.25, out: 0.8, elbow: 0.2 }, rArm: { swing: -0.25, out: 0.8, elbow: 0.2 }, lLeg: { hip: 1.6, knee: 1.15, out: 0.2 }, rLeg: { hip: 1.5, knee: 1.3, out: 0.2 } },
      // the legs come down, knees bent
      { at: 1.12, height: 0.2, lean: -0.04, twist: 0.1, head: 0.4, headTurn: 0.5, pelvis: { pitch: -1.18 }, lArm: { swing: -0.3, out: 0.7, elbow: 0.5 }, rArm: { swing: -0.2, out: 0.7, elbow: 0.3 }, lLeg: { hip: 1.15, knee: 1.4, out: 0.24 }, rLeg: { hip: 1.0, knee: 1.3, out: 0.2 } },
      // settled: rolled a little to his side, propped on an elbow, looking after the runner
      { at: 1.7, height: 0.2, lean: 0.12, twist: 0.3, head: 0.25, headTurn: 0.75, pelvis: { pitch: -1.02, roll: 0.3 }, lArm: { swing: -0.6, out: 0.55, elbow: 1.35 }, rArm: { swing: 0.2, out: 0.5, elbow: 0.8 }, lLeg: { hip: 0.85, knee: 1.25, out: 0.3 }, rLeg: { hip: 1.0, knee: 1.05, out: 0.16 } },
    ],
  },
  // a hand on the top of the helmet or the shoulders, pushing down: the knees buckle and he goes to his knees and
  // hands, then his chest, with little travel back
  drivenDown: {
    // prettier-ignore
    travel: [[0, 0, 0], [0.2, 0.18], [0.4, 0.32, 0.5]],
    slide: { from: 0.4, mu: TURF_MU },
    steps: [],
    down: 0.3,
    // prettier-ignore
    keys: [
      { at: 0, height: 0.9, lean: 0.5, head: 0.1, pelvis: { pitch: 0 }, lArm: { swing: 1.0, out: 0.4, elbow: 0.8 }, rArm: { swing: 1.0, out: 0.4, elbow: 0.8 } },
      { at: 0.1, height: 0.72, lean: 0.7, head: 0.45, pelvis: { pitch: 0.1 }, lArm: { swing: 1.2, out: 0.5, elbow: 0.7 }, rArm: { swing: 1.2, out: 0.5, elbow: 0.7 } },
      { at: 0.3, height: 0.42, lean: 0.55, head: 0.2, pelvis: { pitch: 0.55 }, lArm: { swing: 1.5, out: 0.45, elbow: 0.9 }, rArm: { swing: 1.5, out: 0.45, elbow: 0.9 }, lLeg: { hip: 1.0, knee: 2.0, out: 0.15 }, rLeg: { hip: 0.9, knee: 1.9, out: 0.15 } },
      { at: 0.5, height: 0.2, lean: 0.25, head: -0.3, headTurn: 0.5, pelvis: { pitch: 1.2 }, lArm: { swing: 2.2, out: 0.6, elbow: 1.2 }, rArm: { swing: 2.2, out: 0.6, elbow: 1.2 }, lLeg: { hip: 0.2, knee: 0.7, out: 0.15 }, rLeg: { hip: 0.1, knee: 0.5, out: 0.15 } },
      { at: 1.0, height: 0.2, lean: 0.12, head: -0.2, headTurn: 0.7, pelvis: { pitch: 1.42 }, lArm: { swing: 2.3, out: 0.7, elbow: 1.3 }, rArm: { swing: 2.2, out: 0.7, elbow: 1.2 }, lLeg: { hip: 0.05, knee: 0.3, out: 0.15 }, rLeg: { hip: 0.0, knee: 0.2, out: 0.12 } },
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
    // prettier-ignore
    keys: [
      { at: 0, lean: 0.55, head: -0.3, pelvis: { pitch: 0.45 }, lArm: { swing: 1.9, out: 0.3, elbow: 0.5 }, rArm: { swing: 1.9, out: 0.3, elbow: 0.5 }, lLeg: { hip: 0.5, knee: 0.9, out: 0.08 }, rLeg: { hip: -0.3, knee: 0.4, out: 0.08 } },
      { at: 0.2, lean: 0.2, head: -0.6, pelvis: { pitch: 1.22 }, lArm: { swing: 2.65, out: 0.3, elbow: 0.2 }, rArm: { swing: 2.65, out: 0.3, elbow: 0.2 }, lLeg: { hip: -0.2, knee: 0.3, out: 0.1 }, rLeg: { hip: -0.3, knee: 0.25, out: 0.1 } },
      { at: 0.42, lean: 0.12, head: -0.6, pelvis: { pitch: 1.44 }, lArm: { swing: 2.5, out: 0.4, elbow: 0.55 }, rArm: { swing: 2.5, out: 0.4, elbow: 0.55 }, lLeg: { hip: -0.12, knee: 0.2, out: 0.12 }, rLeg: { hip: -0.16, knee: 0.16, out: 0.12 } },
      { at: 0.5, lean: 0.1, head: -0.5, pelvis: { pitch: 1.5 }, lArm: { swing: 2.35, out: 0.5, elbow: 0.95 }, rArm: { swing: 2.35, out: 0.5, elbow: 0.95 }, lLeg: { hip: -0.05, knee: 0.3, out: 0.14 }, rLeg: { hip: -0.08, knee: 0.22, out: 0.14 } },
      { at: 0.9, lean: 0.08, head: -0.35, headTurn: 0.4, pelvis: { pitch: 1.5 }, lArm: { swing: 2.3, out: 0.6, elbow: 1.05 }, rArm: { swing: 2.2, out: 0.65, elbow: 0.9 }, lLeg: { hip: -0.02, knee: 0.4, out: 0.16 }, rLeg: { hip: -0.05, knee: 0.18, out: 0.14 } },
      { at: 1.5, lean: 0.06, head: -0.15, headTurn: 0.75, pelvis: { pitch: 1.5 }, lArm: { swing: 2.2, out: 0.7, elbow: 1.2 }, rArm: { swing: 2.0, out: 0.7, elbow: 1.0 }, lLeg: { hip: 0.0, knee: 0.3, out: 0.16 }, rLeg: { hip: -0.04, knee: 0.14, out: 0.14 } },
    ],
  },
  // a fall to his left: the outer thigh first, then the hip, the side of the trunk and the arm together, the head
  // held up off the turf
  fallSide: {
    sideways: true,
    // prettier-ignore
    travel: [[0, 0, 0], [0.15, 0.3], [0.35, 0.75], [0.5, 0.95, 1]],
    slide: { from: 0.5, mu: TURF_MU },
    steps: [{ side: 'l', t: [0.1, 0.3], lead: 0, wide: 0.1 }],
    down: 0.44,
    // prettier-ignore
    keys: [
      { at: 0, height: 0.92, lean: 0.2, tilt: 0, head: 0, pelvis: { pitch: 0, roll: 0 }, lArm: { swing: 0.4, out: 0.5, elbow: 0.6 }, rArm: { swing: 0.5, out: 0.6, elbow: 0.6 } },
      { at: 0.15, height: 0.8, lean: 0.15, tilt: -0.3, head: 0.1, pelvis: { pitch: 0, roll: -0.12 }, lArm: { swing: 0.2, out: 1.1, elbow: 0.4 }, rArm: { swing: 0.8, out: 1.0, elbow: 0.5 } },
      { at: 0.44, height: 0.26, lean: 0.1, tilt: -0.2, head: 0.1, headTilt: 0.4, pelvis: { pitch: 0.1, roll: -1.2 }, lArm: { swing: 0.3, out: 0.8, elbow: 0.5 }, rArm: { swing: 0.9, out: 0.7, elbow: 0.8 }, lLeg: { hip: 0.6, knee: 0.8, out: 0.1 }, rLeg: { hip: 0.3, knee: 0.6, out: 0.2 } },
      { at: 0.75, height: 0.2, lean: 0.1, tilt: 0, head: 0.05, headTilt: 0.45, pelvis: { pitch: 0.1, roll: -1.5 }, lArm: { swing: 0.6, out: 0.9, elbow: 0.7 }, rArm: { swing: 0.8, out: 0.4, elbow: 1.0 }, lLeg: { hip: 0.7, knee: 1.0, out: 0.05 }, rLeg: { hip: 0.4, knee: 0.7, out: 0.1 } },
      { at: 1.3, height: 0.2, lean: 0.12, tilt: 0.1, head: 0.05, headTilt: 0.4, headTurn: 0.4, pelvis: { pitch: 0.1, roll: -1.45 }, lArm: { swing: 0.7, out: 0.9, elbow: 1.2 }, rArm: { swing: 0.6, out: 0.3, elbow: 1.1 }, lLeg: { hip: 0.75, knee: 1.1, out: 0.05 }, rLeg: { hip: 0.5, knee: 0.8, out: 0.1 } },
    ],
  },
  // a keeper's dive to his left for a low ball: a power step, the push off the near foot, the top hand leading, and
  // the landing on the thigh, then the hip, then the forearm, never with a leg under him
  keeperDive: {
    sideways: true,
    // prettier-ignore
    travel: [[-0.3, 0, 0], [-0.12, 0.2], [0, 0.45], [0.25, 1.15], [0.45, 1.5, 1.4]],
    slide: { from: 0.45, mu: TURF_MU },
    steps: [{ side: 'l', t: [-0.2, 0.02], lead: 0.28, wide: 0 }],
    air: [0.04, 0.4],
    heights: [0.7, 0.3],
    down: 0.4,
    // prettier-ignore
    keys: [
      { at: -0.3, height: 0.86, lean: 0.4, tilt: 0, head: -0.3, pelvis: { pitch: 0, roll: 0 }, lArm: { swing: 0.55, out: 0.6, elbow: 0.9 }, rArm: { swing: 0.55, out: 0.6, elbow: 0.9 } },
      { at: -0.1, height: 0.76, lean: 0.4, tilt: -0.25, head: -0.25, pelvis: { pitch: 0, roll: -0.18 }, lArm: { swing: 0.5, out: 1.0, elbow: 0.7 }, rArm: { swing: 0.9, out: 0.5, elbow: 0.9 } },
      { at: 0.04, height: 0.7, lean: 0.3, tilt: -0.35, head: -0.2, pelvis: { pitch: 0.05, roll: -0.6 }, lArm: { swing: 0.6, out: 1.7, elbow: 0.4 }, rArm: { swing: 1.9, out: 0.8, elbow: 0.6 }, lLeg: { hip: 0.5, knee: 0.9, out: 0.4 }, rLeg: { hip: 0.1, knee: 0.3, out: 0.1 } },
      { at: 0.24, lean: 0.15, tilt: -0.3, head: -0.15, headTilt: 0.3, pelvis: { pitch: 0.08, roll: -1.3 }, lArm: { swing: 0.5, out: 2.5, elbow: 0.15 }, rArm: { swing: 2.8, out: 0.35, elbow: 0.25 }, lLeg: { hip: 0.35, knee: 0.5, out: 0.2 }, rLeg: { hip: 0.1, knee: 0.35, out: 0.3 } },
      { at: 0.4, lean: 0.12, tilt: -0.2, head: -0.1, headTilt: 0.4, pelvis: { pitch: 0.1, roll: -1.5 }, lArm: { swing: 0.5, out: 2.5, elbow: 0.3 }, rArm: { swing: 2.7, out: 0.4, elbow: 0.4 }, lLeg: { hip: 0.45, knee: 0.7, out: 0.1 }, rLeg: { hip: 0.2, knee: 0.5, out: 0.25 } },
      { at: 0.7, lean: 0.12, tilt: -0.1, head: 0, headTilt: 0.4, pelvis: { pitch: 0.12, roll: -1.52 }, lArm: { swing: 0.6, out: 2.3, elbow: 0.5 }, rArm: { swing: 2.2, out: 0.5, elbow: 0.8 }, lLeg: { hip: 0.55, knee: 0.9, out: 0.05 }, rLeg: { hip: 0.3, knee: 0.6, out: 0.2 } },
      { at: 1.2, lean: 0.14, tilt: 0, head: 0, headTilt: 0.35, headTurn: 0.3, pelvis: { pitch: 0.12, roll: -1.5 }, lArm: { swing: 0.7, out: 2.0, elbow: 0.8 }, rArm: { swing: 1.4, out: 0.5, elbow: 1.1 }, lLeg: { hip: 0.6, knee: 1.0, out: 0.05 }, rLeg: { hip: 0.35, knee: 0.7, out: 0.2 } },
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
      { at: 0, height: 0.2, lean: 0.12, twist: 0.3, head: 0.25, headTurn: 0.75, pelvis: { pitch: -1.02, roll: 0.3 }, lArm: { swing: -0.6, out: 0.55, elbow: 1.35 }, rArm: { swing: 0.2, out: 0.5, elbow: 0.8 }, lLeg: { hip: 0.85, knee: 1.25, out: 0.3 }, rLeg: { hip: 1.0, knee: 1.05, out: 0.16 } },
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
      { at: 0, height: 0.2, lean: 0.06, head: -0.15, headTurn: 0.75, pelvis: { pitch: 1.5 }, lArm: { swing: 2.2, out: 0.7, elbow: 1.2 }, rArm: { swing: 2.0, out: 0.7, elbow: 1.0 }, lLeg: { hip: 0.0, knee: 0.3, out: 0.16 }, rLeg: { hip: -0.04, knee: 0.14, out: 0.14 } },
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
      { at: 0, height: 0.2, lean: 0.12, tilt: 0.1, head: 0.05, headTilt: 0.4, headTurn: 0.4, pelvis: { pitch: 0.1, roll: -1.45 }, lArm: { swing: 0.7, out: 0.9, elbow: 1.2 }, rArm: { swing: 0.6, out: 0.3, elbow: 1.1 }, lLeg: { hip: 0.75, knee: 1.1, out: 0.05 }, rLeg: { hip: 0.5, knee: 0.8, out: 0.1 } },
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
      face: at.yaw,
    });
  }
  path.at(-1).vel = [0, 0];
  path.push({ t: Math.max(duration, t0 + last + 0.1), at: path.at(-1).at, vel: [0, 0], face: at.yaw });
  const steps = (def.steps ?? []).map(step => {
    const side = flip < 0 ? (step.side === 'l' ? 'r' : 'l') : step.side,
      stance = newStance(side, t0 + step.t[0], t0 + step.t[1]),
      hips = whereInto((step.t[0] + step.t[1]) / 2, [0, 0]);
    stance.x = hips[0] + way[0] * step.lead + left[0] * step.wide * flip;
    stance.z = hips[1] + way[1] * step.lead + left[1] * step.wide * flip;
    stance.yaw = at.yaw + (side === 'l' ? 0.2 : -0.2);
    stance.rest = true;
    stance.yTD = stance.yMS = stance.yTO = REST_HEIGHT;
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
  def.air
    ? t0 + def.air[0]
    : def.down !== undefined
      ? t0 + def.down - LEGS_EASE_S
      : def.upAt !== undefined
        ? t0
        : Infinity;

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
/**
 * The layer that poses an actor through a reaction: his trunk, head and arms from the blow on, his hips' height and
 * turn, his legs once he is off his feet, and then all of him laid on the turf. `heightAt(t)` gives his hips' own
 * height at a moment (where a dive leaves from).
 */
export function reactionLayer(def, react, actor, heightAt) {
  const t0 = react.t,
    keys = react.mirror ? mirrored(def.keys) : def.keys,
    // (a leg the chain has is all the chain's: what it does not say of one is at rest)
    track = makeTrack(
      keys.map(({ height, ...rest }) => ({
        ...rest,
        ...(rest.lLeg ? { lLeg: { ...LEG_AT_REST, ...rest.lLeg } } : null),
        ...(rest.rLeg ? { rLeg: { ...LEG_AT_REST, ...rest.rLeg } } : null),
      })),
    ),
    heights = keys.filter(k => k.height !== undefined),
    height = heights.length ? makeCurve(heights.map(k => [k.at, k.height])) : null,
    down = def.down === undefined ? Infinity : t0 + def.down,
    air = def.air ? [t0 + def.air[0], t0 + def.air[1]] : null,
    from = t0 + keys[0].at,
    end = t0 + keys.at(-1).at,
    // a bump passes, a man who has got up is his own again; a man who is down stays down
    passes = def.over || def.upAt !== undefined,
    to = passes ? end + UP_EASE_S : Infinity,
    off = offAt(def, t0),
    up = def.upAt === undefined ? Infinity : t0 + def.upAt,
    pelvis = { pitch: 0, yaw: 0, roll: 0, drop: 0, x: 0, z: 0 },
    turned = newPose();
  let leaves = NaN;
  return {
    t0: from,
    t1: to,
    order: 40,
    react,
    down,
    hips(fa, t) {
      const s = t - t0;
      if (def.over) {
        trackInto(track, s, fa.pose, inForce(t, from, to, ONSET_S, UP_EASE_S), { added: true });
        return;
      }
      const w = passes ? inForce(t, from, to, ONSET_S, UP_EASE_S) : smooth((t - from) / ONSET_S),
        pose = fa.pose;
      fa.reacting = Math.max(fa.reacting, w);
      pelvis.pitch = pelvis.yaw = pelvis.roll = 0;
      trackInto(track, s, pose, w, { pelvis, only: TRUNK });
      // his hips: as high as the chain has them (a thrown body's arc while he is in the air), and turned as it says
      const y0 = heightOf(pose);
      let y = height ? curveAt(height, s) : y0;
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
    limbs(fa, t) {
      if (def.over) return;
      // off his feet his legs are the chain's (and his own again as he stands)
      if (t >= off)
        trackInto(
          track,
          t - t0,
          fa.pose,
          Math.min(smooth((t - off) / LEGS_EASE_S), passes ? smooth((to - t) / UP_EASE_S) : 1),
          { only: LEGS },
        );
      fa.mode = air && t >= air[0] && t < air[1] ? 'air' : t >= down && t < up ? 'down' : 'up';
      // the turf: once he is down all of him is laid on it, neither in it nor over it (through getting up too: he
      // pushes up off it); before that nothing of him goes into it (a hand reaching back, a knee folding under him)
      restOnTurf(
        fa,
        actor.dims,
        fa.mode === 'down' || (t >= off && t < to && def.upAt !== undefined) ? 'down' : fa.mode,
        // (he comes down onto it over a moment: the chain's own heights are not to the centimetre)
        def.upAt === undefined ? smooth((t - down) / LAND_EASE_S) : 1,
      );
    },
  };
}
