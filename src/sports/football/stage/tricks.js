// Football's title reel: the signature moves of the skill tree (../skills.js, the `flair` skills) as tricks one of the
// Kangs does on the field, written as data for the stage's reel (src/sports/stage/reel.js says what a trick is). The
// runner's moves are done on a tackler in the open field; the catches are made downfield, the last one with both feet
// inside the sideline of the end zone: a touchdown. A pass comes down on the hand that catches it and leaves the hand
// that throws it, where the rig has that hand (reel.js handOf). No Three.js: node's tests sample every trick.
import { run, carry, stand, ready, reach, throwing, setToThrow, celebrate } from '../../stage/poses.js';
import { shape, poseAt, placeAt, arc, span, handOf, fromPlayer } from '../../stage/reel.js';
import { YD, FIELD } from './field.js';

const AHEAD = Math.PI / 2; // the trick's forward is +x: the end zone the Kangs go for
const GOAL_X = (FIELD.long / 2 - FIELD.endZone) * YD,
  SIDELINE_Z = (FIELD.wide / 2) * YD;
const OPEN = [16, 3], // the open field, past midfield
  DEEP = [30, -2];
const TURNED = Math.PI;
const HELD = Object.freeze({ held: 'hero' });

const ball = (phase, effort = 1) => carry(phase, effort);
const sprint = t => ball(t * 13);
const chase = t => run(t * 13, 1);
// A tackler who has missed: down on the turf, face first.
const DOWN = { rise: 0.2, pitch: 1.4 };
const lunge = shape({
  lean: 0.5,
  head: -0.4,
  lArm: { swing: 1.5, out: 0.5, elbow: 0.3 },
  rArm: { swing: 1.5, out: 0.5, elbow: 0.3 },
  lLeg: { hip: 0.6, out: 0.2, knee: 0.7 },
  rLeg: { hip: -0.3, out: 0.2, knee: 0.5 },
});

// A tackler who comes up to meet him, goes for him at `beat` (to `s` metres left of the trick's line) and ends on the
// turf.
function tackler(role, { from = 6, to = 1.4, s = 0, bite = 0, beat = 0.5 }) {
  return {
    role,
    place: u =>
      placeAt(
        [
          [0, { f: from, s, yaw: TURNED }],
          [beat - 0.08, { f: to, s, yaw: TURNED }],
          [beat + 0.06, { f: to - 0.7, s: s + bite, yaw: TURNED, rise: 0.15, pitch: 0.7 }],
          [beat + 0.2, { f: to - 1.3, s: s + bite * 1.2, yaw: TURNED, ...DOWN }],
          [1, { f: to - 1.3, s: s + bite * 1.2, yaw: TURNED, ...DOWN }],
        ],
        u,
      ),
    pose: (u, t) =>
      poseAt(
        [
          [0, chase(t)],
          [beat - 0.14, ready(t, 0.9)],
          [beat, lunge],
          [1, lunge],
        ],
        u,
      ),
  };
}

/* ---- Juke: a hard step one way, and gone the other ---- */
function juke() {
  const plant = shape({
      lean: 0.3,
      tilt: -0.3,
      twist: 0.3,
      head: -0.1,
      lArm: { swing: 0.2, out: 0.9, elbow: 0.6 },
      rArm: { swing: 0.35, out: 0.22, elbow: 1.95 },
      lLeg: { hip: 0.35, out: 0.55, knee: 0.5 },
      rLeg: { hip: 0.2, out: 0.1, knee: 0.9 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -5.5 }],
          [0.36, { f: -0.6 }],
          [0.48, { f: 0, s: 0.95, yaw: 0.35 }],
          [0.62, { f: 1.2, s: -0.9, yaw: -0.5 }],
          [1, { f: 6.8, s: -2.0, yaw: -0.1 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, sprint(t)],
          [0.36, sprint(t)],
          [0.47, plant],
          [0.6, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      );
  return {
    key: 'juke',
    seconds: 3.1,
    beat: 0.48,
    at: OPEN,
    facing: AHEAD,
    hero: { place, pose },
    others: [tackler('d1', { from: 6.5, to: 1.9, bite: 1.1, beat: 0.5 })],
    ball: () => HELD,
    shot: { az: [-28, -62], dist: [7.6, 6.6], y: [0.8, 1.1], aim: 1.0, v: 25, h: 30 },
  };
}

/* ---- Spin move: a full turn off the tackler's shoulder ---- */
function spin() {
  const turn = shape({
      lean: 0.28,
      twist: -0.35,
      head: -0.1,
      lArm: { swing: 0.5, out: 0.7, elbow: 1.2 },
      rArm: { swing: 0.35, out: 0.22, elbow: 1.95 },
      lLeg: { hip: 0.3, out: 0.15, knee: 0.6 },
      rLeg: { hip: 0.1, out: 0.3, knee: 0.5 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -5.4 }],
          [0.38, { f: -0.3 }],
          [0.5, { f: 0.5, s: -0.55, yaw: -Math.PI }],
          [0.64, { f: 1.5, s: -0.95, yaw: -Math.PI * 2 }],
          [1, { f: 7, s: -0.9, yaw: -Math.PI * 2 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, sprint(t)],
          [0.36, sprint(t)],
          [0.44, turn],
          [0.62, turn],
          [0.7, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      );
  return {
    key: 'spin',
    seconds: 3.1,
    beat: 0.5,
    at: OPEN,
    facing: AHEAD,
    hero: { place, pose },
    others: [tackler('d1', { from: 6, to: 1.5, s: 0.25, bite: 0.5, beat: 0.5 })],
    ball: () => HELD,
    shot: { az: [-70, 12], dist: [6.6, 6.2], y: [2.9, 1.2], aim: 1.0, v: 25, h: 30 },
  };
}

/* ---- Hurdle: over the tackler who dives at his legs ---- */
function hurdle() {
  const over = shape({
      lean: 0.4,
      head: -0.25,
      lArm: { swing: 0.6, out: 0.9, elbow: 0.5 },
      rArm: { swing: 0.35, out: 0.22, elbow: 1.95 },
      lLeg: { hip: 1.4, out: 0.1, knee: 0.35 },
      rLeg: { hip: -0.75, out: 0.1, knee: 1.25 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -6 }],
          [0.4, { f: -1.3 }],
          [0.5, { f: 0.2, rise: 1.05 }],
          [0.6, { f: 1.7 }],
          [1, { f: 7.4 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, sprint(t)],
          [0.38, sprint(t)],
          [0.47, over],
          [0.54, over],
          [0.64, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      );
  return {
    key: 'hurdle',
    seconds: 3.3,
    beat: 0.5,
    at: OPEN,
    facing: AHEAD,
    hero: { place, pose },
    others: [
      {
        role: 'd1',
        place: u =>
          placeAt(
            [
              [0, { f: 6.5, yaw: TURNED }],
              [0.38, { f: 2.4, yaw: TURNED }],
              [0.48, { f: 1.4, yaw: TURNED, rise: 0.25, pitch: 1.35 }],
              [0.62, { f: 0.4, yaw: TURNED, ...DOWN }],
              [1, { f: 0.2, yaw: TURNED, ...DOWN }],
            ],
            u,
          ),
        pose: (u, t) =>
          poseAt(
            [
              [0, chase(t)],
              [0.34, chase(t)],
              [0.46, lunge],
              [1, lunge],
            ],
            u,
          ),
      },
    ],
    ball: () => HELD,
    shot: { az: [-98, -72], dist: [7.8, 6.8], y: [0.5, 0.75], aim: 1.3, v: 27, h: 32 },
  };
}

/* ---- Stiff arm: a straight arm to the tackler's chest ---- */
function stiffArm() {
  const arm = t => ({
      ...sprint(t),
      twist: 0.3,
      lArm: { swing: 0.35, out: 1.45, elbow: 0.04 },
    }),
    shoved = shape({
      lean: -0.45,
      head: 0.3,
      lArm: { swing: 0.9, out: 0.8, elbow: 0.6 },
      rArm: { swing: 1.2, out: 0.5, elbow: 0.4 },
      lLeg: { hip: 0.5, knee: 0.7 },
      rLeg: { hip: -0.2, knee: 0.5 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -5 }],
          [1, { f: 8 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, sprint(t)],
          [0.3, sprint(t)],
          [0.42, arm(t)],
          [0.66, arm(t)],
          [0.78, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      );
  return {
    key: 'stiffarm',
    seconds: 3.1,
    beat: 0.52,
    at: OPEN,
    facing: AHEAD,
    hero: { place, pose },
    others: [
      {
        // he closes from the runner's left, meets the arm, and is left behind on his back
        role: 'd1',
        place: u =>
          placeAt(
            [
              [0, { f: -3.4, s: 3.4, yaw: -0.5 }],
              [0.44, { f: 0.9, s: 0.85, yaw: -0.35 }],
              [0.6, { f: 2.6, s: 0.95, yaw: -0.2 }],
              [0.76, { f: 3.6, s: 1.5, yaw: -0.2, rise: 0.25, pitch: -1.3 }],
              [1, { f: 3.9, s: 1.6, yaw: -0.2, rise: 0.25, pitch: -1.3 }],
            ],
            u,
          ),
        pose: (u, t) =>
          poseAt(
            [
              [0, chase(t)],
              [0.4, chase(t)],
              [0.5, shoved],
              [1, shoved],
            ],
            u,
          ),
      },
    ],
    ball: () => HELD,
    shot: { az: [30, -4], dist: [6.8, 6.2], y: [1.0, 1.3], aim: 1.1, v: 25, h: 30 },
  };
}

/* ---- Hesitation: a half stop that freezes him, then full speed ---- */
function hesitation() {
  const stall = shape({
      lean: 0.12,
      head: -0.1,
      headTurn: 0.5,
      lArm: { swing: 0.3, out: 0.6, elbow: 1.0 },
      rArm: { swing: 0.35, out: 0.22, elbow: 1.95 },
      lLeg: { hip: 0.3, out: 0.2, knee: 0.5 },
      rLeg: { hip: 0.15, out: 0.2, knee: 0.45 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -5 }],
          [0.34, { f: -0.8 }],
          [0.54, { f: -0.2, yaw: 0.25 }],
          [1, { f: 7.5, s: -2.4, yaw: -0.25 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, sprint(t)],
          [0.3, sprint(t)],
          [0.4, stall],
          [0.52, stall],
          [0.62, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      );
  return {
    key: 'hesitation',
    seconds: 3.0,
    beat: 0.46,
    at: OPEN,
    facing: AHEAD,
    hero: { place, pose },
    others: [
      {
        role: 'd1',
        place: u =>
          placeAt(
            [
              [0, { f: 6, yaw: TURNED }],
              [0.4, { f: 2.2, yaw: TURNED }],
              [0.7, { f: 2.0, s: 0.4, yaw: TURNED - 0.8 }],
              [1, { f: 2.4, s: -0.4, yaw: TURNED - 2.2 }],
            ],
            u,
          ),
        pose: (u, t) =>
          poseAt(
            [
              [0, chase(t)],
              [0.36, ready(t, 0.9)],
              [0.7, ready(t, 0.9)],
              [1, stand(t, 0.9)],
            ],
            u,
          ),
      },
    ],
    ball: () => HELD,
    shot: { az: [-22, -50], dist: [7.2, 6.4], y: [0.8, 1.0], aim: 1.0, v: 25, h: 30 },
  };
}

/* ---- The catches ---- */

// The ball in a posed player's right hand, as the reel's scene holds it there (reelScene.js: a little over the palm).
const BALL_R = 0.09;
const inHand = (place, pose) => {
  const [f, y, s] = fromPlayer(place, handOf(pose, 'r'));
  return [f, y + BALL_R * 0.4, s];
};
const oneHand = shape({
  lean: -0.12,
  twist: 0.25,
  head: -0.55,
  lArm: { swing: 0.7, out: 0.6, elbow: 0.7 },
  rArm: { swing: 3.0, out: 0.22, elbow: 0.08 },
  lLeg: { hip: 0.3, knee: 0.55 },
  rLeg: { hip: -0.25, knee: 0.75 },
});

/* One-handed catch: one arm up over the defender, and it sticks. */
function oneHanded() {
  const CATCH = 0.55,
    LEAP = 0.6,
    place = u =>
      placeAt(
        [
          [0, { f: -7.5 }],
          [0.44, { f: -0.9 }],
          [CATCH, { f: 0, rise: LEAP }],
          [0.68, { f: 1.1 }],
          [1, { f: 6.5 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, chase(t)],
          [0.4, chase(t)],
          [0.5, oneHand],
          [0.62, oneHand],
          [0.74, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      ),
    thrown = [-24, 2, 7],
    hand = inHand(place(CATCH), oneHand);
  return {
    key: 'onehand',
    seconds: 3.6,
    beat: CATCH,
    at: DEEP,
    facing: AHEAD,
    hero: { place, pose },
    others: [
      {
        // the corner on his hip goes up with him, a hand short
        role: 'd1',
        place: u =>
          placeAt(
            [
              [0, { f: -6.6, s: 1.3 }],
              [0.44, { f: -0.6, s: 1.1 }],
              [CATCH, { f: 0.2, s: 1.0, rise: 0.3 }],
              [0.7, { f: 0.9, s: 1.2 }],
              [1, { f: 3.4, s: 1.5 }],
            ],
            u,
          ),
        pose: (u, t) =>
          poseAt(
            [
              [0, chase(t)],
              [0.42, chase(t)],
              [0.52, reach(t * 13, 1)],
              [0.66, reach(t * 13, 1)],
              [0.78, chase(t)],
              [1, run(t * 9, 0.4)],
            ],
            u,
          ),
      },
    ],
    ball: u => (u < CATCH ? arc(thrown, hand, span(u, 0, CATCH), 7.5) : HELD),
    shot: { az: [-30, 2], dist: [8.4, 7.2], y: [0.6, 0.9], aim: 1.6, v: 29, h: 34, reach: 3.1 },
  };
}

/* Toe-tap catch: both feet inside the sideline of the end zone as he falls out. Touchdown. */
function toeTap() {
  const CATCH = 0.52,
    // a step inside the near sideline, five yards into the end zone
    at = [GOAL_X + 5 * YD, SIDELINE_Z - 0.55],
    tap = shape({
      lean: 0.05,
      tilt: 0.42,
      head: -0.3,
      headTurn: 0.6,
      lArm: { swing: 2.3, out: 0.5, elbow: 0.5 },
      rArm: { swing: 2.3, out: 0.35, elbow: 0.5 },
      lLeg: { hip: 0.08, out: -0.05, knee: 0.04 },
      rLeg: { hip: 0, out: -0.02, knee: 0.04 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -6.5, s: 3.2, yaw: -0.4 }],
          [0.42, { f: -0.8, s: 0.5, yaw: -0.4 }],
          [CATCH, { f: 0, s: 0, yaw: 0.5 }],
          [0.7, { f: 0.5, s: -1.5, yaw: 0.5 }],
          [1, { f: 0.8, s: -2.0, yaw: -1.2 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, chase(t)],
          [0.38, chase(t)],
          [0.48, tap],
          [0.6, tap],
          [0.74, ball(t * 9, 0.3)],
          [0.86, celebrate(t)],
          [1, celebrate(t)],
        ],
        u,
      ),
    thrown = [-22, 2, 9],
    hands = inHand(place(CATCH), tap);
  return {
    key: 'toetap',
    seconds: 4.0,
    beat: CATCH,
    at,
    facing: AHEAD,
    hero: { place, pose },
    others: [
      {
        role: 'd1',
        place: u =>
          placeAt(
            [
              [0, { f: -7.6, s: 4.2, yaw: -0.4 }],
              [0.5, { f: -1.5, s: 1.1, yaw: -0.4 }],
              [0.7, { f: -0.6, s: 0.6, yaw: -0.6 }],
              [1, { f: -0.6, s: 0.6, yaw: -0.9 }],
            ],
            u,
          ),
        pose: (u, t) =>
          poseAt(
            [
              [0, chase(t)],
              [0.5, chase(t)],
              [0.7, ready(t, 0.9)],
              [1, stand(t, 0.9)],
            ],
            u,
          ),
      },
    ],
    ball: u => (u < CATCH ? arc(thrown, hands, span(u, 0, CATCH), 6.5) : HELD),
    shot: { az: [-130, -158], dist: [7.4, 6.4], y: [0.7, 1.0], aim: 1.25, v: 27, h: 32 },
  };
}

/* Hail Mary: everything the quarterback has, as far as the end zone. */
function hailMary() {
  const LET_GO = 0.44,
    place = u =>
      placeAt(
        [
          [0, { f: -1.6, s: 0.4, yaw: -0.2 }],
          [0.3, { f: -0.2, s: 0.1, yaw: -0.2 }],
          [1, { f: 0.5, yaw: 0 }],
        ],
        u,
      ),
    pose = (u, t) => {
      if (u < 0.3) return setToThrow(t);
      if (u < 0.56) return throwing(span(u, 0.3, 0.52));
      return poseAt(
        [
          [0.56, throwing(1)],
          [0.8, stand(t, 0.2)],
          [1, stand(t, 0.2)],
        ],
        u,
      );
    },
    far = [31, 2.3, -2.5],
    letGo = inHand(place(LET_GO), pose(LET_GO, 0));
  return {
    key: 'hailmary',
    seconds: 4.0,
    beat: 0.46,
    at: [6, 2],
    facing: AHEAD,
    hero: { place, pose },
    others: [
      {
        // the rusher who gets there a step late
        role: 'd1',
        place: u =>
          placeAt(
            [
              [0, { f: 6, s: -2.5, yaw: TURNED - 0.3 }],
              [0.5, { f: 1.7, s: -0.8, yaw: TURNED - 0.3 }],
              [1, { f: 1.2, s: -0.6, yaw: TURNED - 0.3 }],
            ],
            u,
          ),
        pose: (u, t) =>
          poseAt(
            [
              [0, chase(t)],
              [0.44, chase(t)],
              [0.56, reach(t * 13, 1)],
              [0.8, stand(t, 0.9)],
              [1, stand(t, 0.9)],
            ],
            u,
          ),
      },
      {
        // the receiver it is for, running under it
        role: 'mate',
        place: u =>
          placeAt(
            [
              [0, { f: 16, s: -4 }],
              [0.9, { f: 30.4, s: -2.6 }],
              [1, { f: 32.5, s: -2.6 }],
            ],
            u,
          ),
        pose: (u, t) =>
          poseAt(
            [
              [0, chase(t)],
              [0.8, chase(t)],
              [0.92, reach(t * 13, 1)],
              [1, reach(t * 13, 1)],
            ],
            u,
          ),
      },
    ],
    ball: u => (u < LET_GO ? HELD : arc(letGo, far, span(u, LET_GO, 0.96), 11)),
    shot: { az: [-150, -168], dist: [7.4, 8.4], y: [1.5, 2.3], aim: 1.6, lead: 5, v: 30, h: 38, whip: 30 },
  };
}

const BUILD = {
  juke,
  spin,
  hurdle,
  stiffarm: stiffArm,
  hesitation,
  hailmary: hailMary,
  onehand: oneHanded,
  toetap: toeTap,
};
/** Every trick football's reel can show, by its skill's key. */
export const TRICK_KEYS = Object.freeze(Object.keys(BUILD));
/** What the reel shows a team that has learned none of them, and how a run ends: the toe-tap in the end zone. */
export const SHOWCASE = Object.freeze(['juke', 'spin', 'hurdle', 'stiffarm', 'onehand', 'toetap']);
export const FINISHERS = Object.freeze(['toetap']);
/** The moment a still frame shows: over the tackler. */
export const STILL = Object.freeze({ key: 'hurdle', r: 0.5 });
/** A trick by its key (built fresh: a trick holds no state). */
export const trick = key => BUILD[key]?.() ?? null;
/** The field's half sizes with its end zones, in metres: a trick's bounds (a step past the sideline is the apron). */
export const BOUNDS = Object.freeze([(FIELD.long / 2) * YD, SIDELINE_Z + 3]);
