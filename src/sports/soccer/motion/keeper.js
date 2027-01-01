// The goalkeeper: how he stands, the ways his hands take a shot, and the ways he goes down for one. A catalogue
// fragment: spread `KEEPER.kinds`, `KEEPER.reactions` and `KEEPER.acts` into the catalogue a scene is compiled with.
//
//   acts       set (on his toes, hands low and ready); he shuffles across his line on the 'shuffle' gait
//   kinds      save.catch (the W: thumbs together behind a ball at his chest or over his head), save.scoop (a low
//              ball: palms up, little fingers together, gathered into the chest), save.clutch (onto the chest and
//              hugged), save.parry (both palms behind it, pushed wide), save.palm (one, at full stretch),
//              save.tip (one hand, over the bar)
//   reactions  dive.low, dive.high, collapse: written to his left (`mirror` for his right). A dive that saves is the
//              dive plus a save touch at the moment his hands get there; beaten, it is the dive alone and his head
//              turns to see it go in.
//
// The figures are the soccer reference's goalkeeping section (docs/sport-motion/README.md): a power step towards
// the ball, the push off the near foot, the top hand leading, and the landing on the thigh, then the hip, then the
// forearm, never with a leg under him.
import { ACTS } from '../../motion/acts.js';
import { TURF_MU } from '../../motion/body.js';
import { REACTIONS } from '../../motion/react.js';

// (a ball brought in is brought ONTO his chest: its middle its own radius in front of his chest's front, which on
// the modelled keeper is 15 cm ahead of the line of his spine)
const take = o => ({ surface: 'palm', mode: 'catch', hands: 2, spread: 0.85, give: 0.12, rise: 0.26, ...o });

/** The keeper's part of soccer's catalogue. */
export const KEEPER = Object.freeze({
  acts: Object.freeze({ set: ACTS.keeper }),
  kinds: Object.freeze({
    'save.catch': take({ meet: [0, 1.34, 0.4], bring: [0, 1.24, 0.27] }),
    'save.catch.high': take({
      meet: [0, 2.05, 0.24],
      bring: [0, 1.28, 0.27],
      keep: 0.34,
      // prettier-ignore
      keys: [{ at: -0.2, lean: -0.06, head: -0.5 }, { at: 0, lean: -0.08, head: -0.55 }, { at: 0.34, lean: 0.1, head: 0 }],
    }),
    'save.scoop': take({
      meet: [0, 0.3, 0.42],
      bring: [0, 1.16, 0.27],
      lift: -0.8,
      spread: 0.55,
      keep: 0.4,
      // prettier-ignore
      keys: [{ at: -0.25, lean: 0.5, head: 0.35, pelvis: { drop: 0.3 } }, { at: 0, lean: 0.62, head: 0.4, pelvis: { drop: 0.38 } }, { at: 0.4, lean: 0.2, head: 0.1, pelvis: { drop: 0.05 } }],
    }),
    'save.clutch': take({ meet: [0, 1.1, 0.3], bring: [0, 1.14, 0.255], give: 0.08, spread: 1.1 }),
    'save.parry': Object.freeze({
      surface: 'palm',
      mode: 'strike',
      passive: true, // the ball's own bounce off a firm hand: the hand need not be moving as a boot must
      hands: 2,
      k: 0.55,
      spread: 0.45,
      rise: 0.22,
      fall: 0.12,
    }),
    // at full stretch only one hand gets there: a strong palm behind it, the elbow under the arm (which is what
    // lets the palm of an arm laid out along the turf face up the field)
    'save.palm': Object.freeze({
      surface: 'palm',
      mode: 'strike',
      passive: true,
      hands: 1,
      pole: [0, -1, 0],
      k: 0.5,
      rise: 0.22,
      fall: 0.12,
    }),
    'save.tip': Object.freeze({
      surface: 'fingers',
      mode: 'strike',
      passive: true,
      hands: 1,
      k: 0.4,
      rise: 0.2,
      fall: 0.12,
    }),
  }),
  reactions: Object.freeze({
    'dive.low': REACTIONS.keeperDive,
    // for a ball at the top corner: a longer flight, higher, the body nearly level, both arms up to it; he comes
    // down as the low dive does: the side of his under leg, his hip, his side, his forearm
    'dive.high': Object.freeze({
      ...REACTIONS.keeperDive,
      // prettier-ignore
      travel: [[-0.34, 0, 0], [-0.14, 0.22], [0, 0.5], [0.3, 1.5], [0.55, 2.1, 1.6]],
      slide: { from: 0.55, mu: TURF_MU },
      steps: [{ side: 'l', t: [-0.22, 0.02], lead: 0.3, wide: 0 }],
      air: [0.04, 0.5],
      heights: [0.78, 0.36],
      down: 0.5,
      // prettier-ignore
      plants: [
        { limb: 'lHand', t: [0.8, 99], at: [1.0, 0.14], rides: 0.8, prop: true, pole: [0.2, -0.9, -0.4], reach: 0.14, lift: 0 },
        { limb: 'rHand', t: [0.88, 99], at: [0.74, 0.36], rides: 0.88, reach: 0.25, lift: 0.1 },
      ],
      // prettier-ignore
      keys: [
        { at: -0.34, height: 0.84, lean: 0.42, twist: 0, tilt: 0, head: -0.3, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: 0 }, lArm: { swing: 0.55, out: 0.6, elbow: 0.9 }, rArm: { swing: 0.55, out: 0.6, elbow: 0.9 } },
        { at: -0.12, height: 0.7, lean: 0.42, twist: 0, tilt: -0.25, head: -0.3, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: -0.16 }, lArm: { swing: 0.7, out: 1.1, elbow: 0.7 }, rArm: { swing: 1.2, out: 0.5, elbow: 0.9 } },
        { at: 0.04, height: 0.78, lean: 0.2, twist: 0, tilt: -0.3, head: -0.35, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: -0.5 }, lArm: { swing: 2.1, out: 0.9, elbow: 0.35 }, rArm: { swing: 2.4, out: 0.5, elbow: 0.45 }, lLeg: { hip: 0.3, knee: 0.5, out: 0.3 }, rLeg: { hip: 0, knee: 0.3, out: 0.1 } },
        { at: 0.28, lean: 0.05, twist: 0, tilt: -0.15, head: -0.3, headTurn: 0, headTilt: 0.2, pelvis: { pitch: 0, yaw: 0, roll: -1.0 }, lArm: { swing: 2.68, out: 0.62, elbow: 0.12 }, rArm: { swing: 2.9, out: 0.2, elbow: 0.15 }, lLeg: { hip: 0.1, knee: 0.3, out: 0.15 }, rLeg: { hip: 0.2, knee: 0.5, out: 0.3 } },
        { at: 0.5, lean: 0.1, twist: 0, tilt: 0.12, head: -0.1, headTurn: 0, headTilt: 0.4, pelvis: { pitch: 0.1, yaw: 0, roll: -1.25 }, lArm: { swing: 0.6, out: 2.85, elbow: 0.2 }, rArm: { swing: 2.6, out: 0.4, elbow: 0.4 }, lLeg: { hip: 0.25, knee: 0.35, out: 0 }, rLeg: { hip: 0.6, knee: 0.9, out: 0.25 } },
        { at: 0.58, lean: 0.12, twist: 0, tilt: 0.04, head: -0.05, headTurn: 0, headTilt: 0.4, pelvis: { pitch: 0.1, yaw: 0, roll: -1.48 }, lArm: { swing: 0.65, out: 2.85, elbow: 0.25 }, rArm: { swing: 2.4, out: 0.45, elbow: 0.6 }, lLeg: { hip: 0.35, knee: 0.55, out: 0.02 }, rLeg: { hip: 0.5, knee: 0.85, out: 0.22 } },
        { at: 0.72, lean: 0.12, twist: 0, tilt: 0.02, head: 0, headTurn: 0, headTilt: 0.4, pelvis: { pitch: 0.12, yaw: 0, roll: -1.52 }, lArm: { swing: 0.65, out: 2.8, elbow: 0.35 }, rArm: { swing: 2.2, out: 0.5, elbow: 0.8 }, lLeg: { hip: 0.45, knee: 0.7, out: 0.05 }, rLeg: { hip: 0.4, knee: 0.75, out: 0.2 } },
        { at: 1.3, lean: 0.14, twist: 0, tilt: 0, head: 0, headTurn: 0.3, headTilt: 0.35, pelvis: { pitch: 0.12, yaw: 0, roll: -1.5 }, lArm: { swing: 0.7, out: 2.0, elbow: 0.8 }, rArm: { swing: 1.4, out: 0.5, elbow: 1.1 }, lLeg: { hip: 0.6, knee: 1.0, out: 0.05 }, rLeg: { hip: 0.35, knee: 0.7, out: 0.2 } },
      ],
    }),
    // for a low ball close to him: no step and no flight: the near leg folds away and he drops onto the side of it,
    // then his hip, then his side and his forearm
    collapse: Object.freeze({
      sideways: true,
      // prettier-ignore
      travel: [[0, 0, 0], [0.18, 0.2], [0.36, 0.5, 0.9]],
      slide: { from: 0.36, mu: TURF_MU },
      steps: [],
      off: 0.16,
      down: 0.34,
      lands: ['Thigh|Shin', 'Fore'],
      // prettier-ignore
      plants: [
        // his far foot stays where it is as the near leg folds away under him
        { limb: 'rFoot', t: [0.1, 0.42], at: 'step', reach: 0.06, lift: 0, toes: 0 },
        { limb: 'lHand', t: [0.6, 99], at: [0.98, 0.14], rides: 0.6, prop: true, pole: [0.2, -0.9, -0.4], reach: 0.14, lift: 0 },
        { limb: 'rHand', t: [0.7, 99], at: [0.72, 0.36], rides: 0.7, reach: 0.25, lift: 0.1 },
      ],
      // prettier-ignore
      keys: [
        { at: 0, height: 0.8, lean: 0.4, twist: 0, tilt: 0, head: 0.2, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, yaw: 0, roll: 0 }, lArm: { swing: 0.5, out: 0.6, elbow: 0.9 }, rArm: { swing: 0.5, out: 0.6, elbow: 0.9 } },
        { at: 0.16, height: 0.56, lean: 0.4, twist: 0, tilt: -0.2, head: 0.3, headTurn: 0, headTilt: 0.1, pelvis: { pitch: 0, yaw: 0, roll: -0.5 }, lArm: { swing: 0.4, out: 1.3, elbow: 0.5 }, rArm: { swing: 1.0, out: 0.7, elbow: 0.7 } },
        { at: 0.34, height: [0.34, -1.8], lean: 0.25, twist: 0, tilt: 0.1, head: 0.2, headTurn: 0, headTilt: 0.3, pelvis: { pitch: 0.1, yaw: 0, roll: -1.2 }, lArm: { swing: 0.6, out: 2.85, elbow: 0.25 }, rArm: { swing: 1.9, out: 0.9, elbow: 0.5 }, lLeg: { hip: 0.7, knee: 1.1, out: 0.1 }, rLeg: { hip: 0.3, knee: 0.6, out: 0.25 } },
        { at: 0.44, height: 0 },
        { at: 0.6, lean: 0.15, twist: 0, tilt: 0, head: 0.1, headTurn: 0, headTilt: 0.4, pelvis: { pitch: 0.12, yaw: 0, roll: -1.5 }, lArm: { swing: 0.65, out: 2.8, elbow: 0.35 }, rArm: { swing: 2.2, out: 0.5, elbow: 0.6 }, lLeg: { hip: 0.6, knee: 1.0, out: 0.05 }, rLeg: { hip: 0.35, knee: 0.7, out: 0.2 } },
        { at: 1.1, lean: 0.14, twist: 0, tilt: 0, head: 0, headTurn: 0.3, headTilt: 0.35, pelvis: { pitch: 0.12, yaw: 0, roll: -1.5 }, lArm: { swing: 0.7, out: 2.0, elbow: 0.8 }, rArm: { swing: 1.4, out: 0.5, elbow: 1.1 }, lLeg: { hip: 0.6, knee: 1.0, out: 0.05 }, rLeg: { hip: 0.35, knee: 0.7, out: 0.2 } },
      ],
    }),
  }),
});
