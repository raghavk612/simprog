// Soccer's defenders: how one stands off an attacker, pokes at the ball, and what he does when he is beaten. A
// catalogue fragment: spread `DEFEND.kinds`, `DEFEND.reactions` and `DEFEND.acts` into the catalogue a scene is
// compiled with.
//
//   acts       jockey (side-on and low, weight on the balls of his feet; he gives ground on the 'backpedal' or
//              'shuffle' gait)
//   kinds      stab (a poke at the ball with the toe of the front foot), block.sole (the sole put in front of it)
//   reactions  turn.late (he turns after the man who has gone by, the head first), bumped (the core's), beaten (he
//              reaches, straightens and looks after the ball), block.slide (he goes to ground to block, on his
//              hip, the far leg out): each over what he is doing but the slide, which takes him. Written for an
//              attacker going by on his left; `mirror` for his right.
//
// A defender reacts a fifth to a quarter of a second after the move that beats him, never with it (../../motion
// MISSES.onset).
import { ACTS } from '../../motion/acts.js';
import { TURF_MU } from '../../motion/body.js';
import { REACTIONS } from '../../motion/react.js';

// Side-on, low, the front shoulder to the attacker.
function jockeyInto(t, seed, out) {
  ACTS.ready.into(t, seed, out);
  out.twist += 0.38;
  out.lean += 0.06;
  out.headTurn -= 0.32;
  return out;
}

/** The defenders' part of soccer's catalogue. */
export const DEFEND = Object.freeze({
  acts: Object.freeze({ jockey: Object.freeze({ into: jockeyInto, pins: true }) }),
  kinds: Object.freeze({
    // the front foot pokes the ball away and comes straight back: a short leg, no backswing to speak of
    stab: Object.freeze({
      surface: 'toe',
      mode: 'strike',
      k: 0.9,
      meet: [-0.12, null, 0.62],
      toe: [0, 0, 1],
      plant: { x: 0.3, z: -0.5, yaw: 0.2, lead: 0.2, hold: 0.3 },
      free: [-0.26, 0.26],
      // prettier-ignore
      keys: [
        { at: -0.16, rLeg: { hip: -0.2, knee: 0.7 }, lean: 0.24, pelvis: { drop: 0.08 } },
        { at: 0, rLeg: {}, lean: 0.3, pelvis: { drop: 0.12, yaw: 0.12 } },
        { at: 0.14, rLeg: { hip: -0.1, knee: 0.5 }, lean: 0.22, pelvis: { drop: 0.06 } },
      ],
      rates: { hip: 4, knee: -8 },
      speedRef: 6,
      rise: 0.14,
      fall: 0.2,
    }),
    // the sole put down in front of a ball that is played at him: it stops on it
    'block.sole': Object.freeze({
      surface: 'sole',
      mode: 'cushion',
      k: 0.2,
      meet: [-0.1, null, 0.5],
      toe: [0, 0.35, 1],
      plant: { x: 0.28, z: -0.42, yaw: 0.15, lead: 0.2, hold: 0.35 },
      free: [-0.28, 0.3],
      // prettier-ignore
      keys: [{ at: -0.18, rLeg: { hip: -0.1, knee: 0.5 }, lean: 0.2 }, { at: 0, rLeg: {}, lean: 0.24 }, { at: 0.2, rLeg: { hip: -0.05, knee: 0.3 }, lean: 0.16 }],
      span: 0.08,
      rise: 0.16,
      fall: 0.22,
    }),
  }),
  reactions: Object.freeze({
    bumped: REACTIONS.bumped,
    'turn.late': Object.freeze({
      over: true,
      // prettier-ignore
      keys: [
        { at: 0, twist: 0, headTurn: 0, lean: 0 },
        { at: 0.14, twist: 0.1, headTurn: 0.6, lean: -0.04 },
        { at: 0.36, twist: 0.5, headTurn: 0.8, lean: -0.08, lArm: { out: 0.35 }, rArm: { out: 0.25 } },
        { at: 0.7, twist: 0.3, headTurn: 0.5, lean: -0.03, lArm: { out: 0.15 }, rArm: { out: 0.1 } },
        { at: 1, twist: 0, headTurn: 0, lean: 0, lArm: { out: 0 }, rArm: { out: 0 } },
      ],
    }),
    beaten: Object.freeze({
      over: true,
      // prettier-ignore
      keys: [
        { at: 0, lean: 0, twist: 0, head: 0, headTurn: 0 },
        { at: 0.18, lean: 0.16, twist: 0.3, head: -0.1, headTurn: 0.5, lArm: { swing: 0.5, out: 0.5 }, rArm: { out: 0.3 } },
        { at: 0.45, lean: -0.1, twist: 0.45, head: -0.2, headTurn: 0.85, lArm: { swing: 0.2, out: 0.5 }, rArm: { out: 0.4 } },
        { at: 0.9, lean: -0.04, twist: 0.2, head: -0.1, headTurn: 0.6, lArm: { swing: 0, out: 0.2 }, rArm: { out: 0.15 } },
        { at: 1.3, lean: 0, twist: 0, head: 0, headTurn: 0, lArm: { swing: 0, out: 0 }, rArm: { out: 0 } },
      ],
    }),
    // he goes on as he was going, down onto the outside of his left leg, tucked under him, and his left hip, the
    // right leg out in front to block, his left hand on the turf behind him
    'block.slide': Object.freeze({
      travel: null,
      slide: { from: 0.26, mu: TURF_MU },
      steps: [],
      off: 0.08,
      down: 0.26,
      lands: ['pelvis|Thigh|Shin', 'Fore|Upper'],
      // prettier-ignore
      plants: [{ limb: 'lHand', t: [0.32, 99], at: [0.46, -0.3], rides: 0.32, lift: 0.25 }],
      // prettier-ignore
      keys: [
        { at: 0, height: 0.84, lean: 0.2, twist: 0, tilt: 0, head: 0, headTurn: 0, headTilt: 0, pelvis: { pitch: 0, roll: 0, yaw: 0 }, lArm: { swing: 0.3, out: 0.5, elbow: 0.6 }, rArm: { swing: 0.4, out: 0.6, elbow: 0.6 } },
        { at: 0.14, height: 0.52, lean: -0.1, twist: 0, tilt: 0.05, head: 0.2, headTurn: 0, headTilt: 0, pelvis: { pitch: -0.35, roll: -0.5, yaw: 0.2 }, lArm: { swing: 0.2, out: 0.9, elbow: 0.5 }, rArm: { swing: 0.6, out: 0.8, elbow: 0.5 }, lLeg: { hip: 1.0, knee: 1.4, out: 0.45, twist: 0.3 }, rLeg: { hip: 0.9, knee: 0.6, out: 0 } },
        { at: 0.26, height: [0.22, -2.2], lean: -0.2, twist: 0, tilt: 0.1, head: 0.35, headTurn: 0, headTilt: 0, pelvis: { pitch: -0.75, roll: -1.0, yaw: 0.3 }, lArm: { swing: -0.1, out: 0.9, elbow: 0.5 }, rArm: { swing: 0.5, out: 0.9, elbow: 0.5 }, lLeg: { hip: 1.1, knee: 1.6, out: 0.7, twist: 0.5 }, rLeg: { hip: 0.85, knee: 0.15, out: -0.2, twist: 0 } },
        { at: 0.34, height: 0 },
        { at: 0.6, lean: -0.1, twist: 0, tilt: 0.1, head: 0.4, headTurn: 0, headTilt: 0, pelvis: { pitch: -0.8, roll: -1.1, yaw: 0.3 }, lArm: { swing: -0.8, out: 0.7, elbow: 0.7 }, rArm: { swing: 0.3, out: 0.8, elbow: 0.6 }, lLeg: { hip: 1.1, knee: 1.6, out: 0.7, twist: 0.5 }, rLeg: { hip: 0.8, knee: 0.2, out: -0.25, twist: 0 } },
        { at: 1.2, lean: 0.05, twist: 0, tilt: 0.05, head: 0.3, headTurn: 0.3, headTilt: 0, pelvis: { pitch: -0.8, roll: -1.1, yaw: 0.25 }, lArm: { swing: -0.6, out: 0.6, elbow: 1.0 }, rArm: { swing: 0.7, out: 0.15, elbow: 1.1 }, lLeg: { hip: 1.1, knee: 1.6, out: 0.7, twist: 0.5 }, rLeg: { hip: 0.7, knee: 0.5, out: -0.2, twist: 0 } },
      ],
    }),
  }),
});
