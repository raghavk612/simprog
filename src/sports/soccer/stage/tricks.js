// Soccer's title reel: the signature moves of the skill tree (../skills.js, the `flair` skills) as tricks one of the
// Kangs does on the pitch, written as data for the stage's reel (src/sports/stage/reel.js says what a trick is). The
// dribbles are done on a defender out on the pitch; the finishes are taken from the penalty spot against the keeper.
// Where a foot plays the ball, the ball is put where the rig has that foot (reel.js footOf: the box figure's and
// the modelled athlete's feet are in the same places), and a finish that crosses the line is handed to the goal's net
// (./net.js), which gives, drops it and lets it bounce. No Three.js: node's tests sample every trick.
import { run, stand, ready, kick, celebrate } from '../../stage/poses.js';
import { shape, poseAt, placeAt, arc, span, footOf, fromPlayer } from '../../stage/reel.js';
import { PITCH, GOAL } from './pitch.js';
import { nettedShot } from './net.js';

const AHEAD = Math.PI / 2; // the trick's forward is +x: the goal the Kangs attack
const R = 0.11; // the ball's radius
const SPOT = [PITCH.long / 2 - 11, 0], // the penalty spot
  TO_GOAL = 11,
  OUT = [8, 9]; // where the dribbles are done: the middle of the attacking half
const TURNED = Math.PI; // facing back down the trick: a defender, the keeper

const mix = (a, b, k) => a + (b - a) * k;
// The ball at a running player's feet: a touch ahead of him, nudged with his stride.
const atFeet = (place, t, lead = 0.62) => fromPlayer(place, [lead + Math.sin(t * 9) * 0.08, R, -0.06]);
// The ball against a part of a posed player's foot (reel.js FOOT): a ball's radius off the part the way `off` points
// in his own frame ([forward, up, left]), and never under the grass.
const touching = (place, pose, side, part, off = [0, 1, 0]) => {
  const reach = R / (Math.hypot(...off) || 1),
    [f, y, s] = footOf(pose, side, part),
    at = fromPlayer(place, [f + off[0] * reach, y + off[1] * reach, s + off[2] * reach]);
  return [at[0], Math.max(R, at[1]), at[2]];
};
const ABOVE = [0, 1, 0],
  AHEAD_OF = [1, 0, 0],
  LEFT_OF = [0.3, 0, 1],
  RIGHT_OF = [0.3, 0, -1];
const jog = (t, effort = 0.45) => run(t * 9, effort);
const sprint = t => run(t * 13, 1);

// A defender who comes to meet him, is beaten at `beat`, and turns to watch him go. `lunge` is the side he goes to
// (metres to the trick's left), `up` lifts his chin for a ball over his head.
function defender(role, { from = 3.4, to = 1.5, s = 0, beat = 0.5, lunge = 0, up = 0 }) {
  const beaten = shape({
    lean: 0.35,
    tilt: lunge * 0.28,
    head: -up,
    lArm: { swing: 0.5, out: 0.7, elbow: 0.5 },
    rArm: { swing: 0.5, out: 0.7, elbow: 0.5 },
    lLeg: { hip: 0.55, out: 0.32, knee: 0.75 },
    rLeg: { hip: 0.1, out: 0.32, knee: 0.4 },
  });
  return {
    role,
    place: u =>
      placeAt(
        [
          [0, { f: from, s, yaw: TURNED }],
          [beat - 0.08, { f: to, s, yaw: TURNED }],
          [beat + 0.12, { f: to - 0.25, s: s + lunge, yaw: TURNED }],
          [0.95, { f: to - 0.1, s: s + lunge, yaw: TURNED + (lunge <= 0 ? 2.4 : -2.4) }],
        ],
        u,
      ),
    pose: (u, t) =>
      poseAt(
        [
          [0, jog(t)],
          [beat - 0.1, ready(t, 1.3)],
          [beat + 0.1, beaten],
          [0.92, stand(t, 1.3)],
        ],
        u,
      ),
  };
}

/* ---- Around the world: the foot circles the ball in the air ---- */
function aroundWorld() {
  const TOUCH_EVERY = 0.11, // of the move, between two touches off the laces
    FIRST = TOUCH_EVERY / 2,
    LAST = FIRST + TOUCH_EVERY * 2, // the third touch sends it up to hang
    ROUND = [0.42, 0.74], // the foot goes round it
    CAUGHT = 0.82,
    up = k =>
      shape({
        lean: -0.04,
        lArm: { swing: -0.2, out: 0.75, elbow: 0.5 },
        rArm: { swing: 0.25, out: 0.8, elbow: 0.45 },
        lLeg: { hip: 0.05, knee: 0.18 },
        rLeg: { hip: mix(0.5, 0.95, k), out: 0.06, knee: mix(1.0, 0.55, k) },
      }),
    // the right foot round the ball: out, over the top, and back in under it
    circle = (a, wide = 1) =>
      shape({
        lean: -0.06,
        tilt: 0.08,
        lArm: { swing: -0.3, out: 0.95, elbow: 0.35 },
        rArm: { swing: 0.3, out: 0.95, elbow: 0.35 },
        lLeg: { hip: 0.05, knee: 0.2 },
        rLeg: {
          hip: 0.95 + Math.cos(a) * 0.32 * wide,
          out: Math.sin(a) * 0.5 * wide,
          knee: 0.5 + Math.cos(a) * 0.3 * wide,
        },
      }),
    spot = { f: 0, s: 0, yaw: -0.5, rise: 0, pitch: 0 },
    place = () => spot,
    // the foot comes up to meet the ball at each touch, and is down between them
    lift = u => Math.abs(Math.cos(((u - FIRST) / TOUCH_EVERY) * Math.PI)),
    pose = (u, t) => {
      if (u < LAST + FIRST) return up(lift(u));
      if (u < ROUND[0])
        return poseAt(
          [
            [LAST + FIRST, up(0)],
            [ROUND[0], circle(0)],
          ],
          u,
        );
      if (u < ROUND[1]) return circle(span(u, ...ROUND) * Math.PI * 2);
      return poseAt(
        [
          [ROUND[1], circle(0)],
          [CAUGHT, up(1)],
          [0.92, up(0.2)],
          [1, stand(t, 0.2)],
        ],
        u,
      );
    },
    touch = touching(spot, up(1), 'r', 'laces', ABOVE), // on the laces, the foot up
    hang = touching(spot, circle(0, 0), 'r', 'laces', ABOVE); // the middle of the foot's circle
  return {
    key: 'aroundworld',
    seconds: 3.3,
    beat: 0.55,
    at: OUT,
    facing: AHEAD,
    hero: { place, pose },
    others: [],
    ball(u) {
      // off the laces and back down to them, the third touch up to where it hangs while the foot goes round it;
      // then it drops to the laces again and is put down
      if (u < LAST) {
        const k = ((((u - FIRST) / TOUCH_EVERY) % 1) + 1) % 1;
        return [touch[0], touch[1] + k * (1 - k) * 2.2, touch[2]];
      }
      if (u < ROUND[0]) return arc(touch, hang, span(u, LAST, ROUND[0]), 0.22);
      if (u < ROUND[1]) return [hang[0], hang[1] + Math.sin(span(u, ...ROUND) * Math.PI) * 0.07, hang[2]];
      if (u < CAUGHT) return arc(hang, touch, span(u, ROUND[1], CAUGHT), 0.08);
      return touching(spot, pose(u, u * 3.3), 'r', 'laces', ABOVE);
    },
    shot: { az: [-122, -64], dist: [6.6, 5.6], y: [0.8, 1.3], aim: 1.0, v: 24, h: 28 },
  };
}

/* ---- Rainbow flick: rolled up the heel and over the defender ---- */
function rainbow() {
  const flick = shape({
      lean: 0.55,
      head: 0.2,
      rise: 0.16,
      lArm: { swing: -0.5, out: 0.6, elbow: 0.5 },
      rArm: { swing: -0.5, out: 0.6, elbow: 0.5 },
      lLeg: { hip: 0.2, knee: 0.5 },
      rLeg: { hip: -0.55, knee: 1.75 },
    }),
    set = shape({ lean: 0.25, lLeg: { hip: 0.2, knee: 0.5 }, rLeg: { hip: 0.1, knee: 0.4 } }),
    place = u =>
      placeAt(
        [
          [0, { f: -4.2 }],
          [0.32, { f: -0.3 }],
          [0.5, { f: 0 }],
          [0.66, { f: 1.9, s: -1.25 }],
          [0.82, { f: 4.0, s: -0.3 }],
          [1, { f: 6.6 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, jog(t)],
          [0.3, jog(t)],
          [0.4, set],
          [0.5, flick],
          [0.6, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      ),
    land = [4.6, R, -0.2],
    trapped = touching(place(0.42), pose(0.42, 0), 'l', 'heel', [-1, 0, -0.6]),
    flicked = touching(place(0.5), flick, 'r', 'heel', ABOVE);
  return {
    key: 'rainbow',
    seconds: 3.6,
    beat: 0.58,
    at: OUT,
    facing: AHEAD,
    hero: { place, pose },
    others: [defender('d1', { from: 4.4, to: 2.2, beat: 0.52, up: 0.75 })],
    ball(u, { hero }) {
      const t = u * 3.6;
      if (u < 0.32) return atFeet(hero, t);
      // trapped between his heels, rolled up the back of the standing leg, then off the right heel and over
      if (u < 0.42) return arc(atFeet(hero, t), trapped, span(u, 0.32, 0.42));
      if (u < 0.5) return arc(trapped, flicked, span(u, 0.42, 0.5));
      if (u < 0.82) return arc(flicked, land, span(u, 0.5, 0.82), 2.3);
      return arc(land, atFeet(hero, t), span(u, 0.82, 0.9));
    },
    shot: { az: [-50, -30], dist: [8.4, 7.4], y: [0.6, 0.85], aim: 1.25, v: 30, h: 34 },
  };
}

/* ---- Maradona roulette: a full turn over the ball, one sole after the other ---- */
function roulette() {
  const turn = shape({
      lean: 0.16,
      twist: 0.3,
      lArm: { swing: 0.2, out: 1.0, elbow: 0.4 },
      rArm: { swing: -0.2, out: 1.0, elbow: 0.4 },
      lLeg: { hip: 0.12, knee: 0.35 },
      rLeg: { hip: 0.55, out: 0.1, knee: 0.75 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -3.8 }],
          [0.34, { f: 0 }],
          [0.5, { f: 0.7, s: -0.8, yaw: Math.PI }],
          [0.68, { f: 1.9, s: -1.35, yaw: Math.PI * 2 }],
          [1, { f: 6.2, s: -0.8, yaw: Math.PI * 2 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, jog(t, 0.6)],
          [0.3, jog(t, 0.6)],
          [0.4, turn],
          [0.64, turn],
          [0.74, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      );
  return {
    key: 'roulette',
    seconds: 3.2,
    beat: 0.5,
    at: OUT,
    facing: AHEAD,
    hero: { place, pose },
    others: [defender('d1', { from: 3.9, to: 1.6, beat: 0.46, lunge: 0.8 })],
    ball(u, { hero }) {
      const t = u * 3.2;
      if (u < 0.34 || u > 0.74) return atFeet(hero, t);
      // dragged round with him: under the right sole into the turn, under the left out of it
      const right = touching(hero, pose(u, t), 'r', 'sole', AHEAD_OF),
        left = touching(hero, pose(u, t), 'l', 'sole', AHEAD_OF),
        k = span(u, 0.5, 0.58),
        under = [mix(right[0], left[0], k), R, mix(right[2], left[2], k)];
      if (u < 0.4) return arc(atFeet(hero, t), under, span(u, 0.34, 0.4));
      if (u > 0.66) return arc(under, atFeet(hero, t), span(u, 0.66, 0.74));
      return under;
    },
    shot: { az: [-50, 48], dist: [6.8, 6.2], y: [3.4, 1.3], aim: 0.95, v: 25, h: 30 },
  };
}

/* ---- Sombrero flick: a soft lift over the man who presses ---- */
function sombrero() {
  const scoop = shape({
      lean: -0.08,
      lArm: { swing: -0.3, out: 0.6, elbow: 0.5 },
      rArm: { swing: 0.4, out: 0.6, elbow: 0.5 },
      lLeg: { hip: 0, knee: 0.25 },
      rLeg: { hip: 1.0, knee: 0.45 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -2.6 }],
          [0.34, { f: 0 }],
          [0.46, { f: 0.15 }],
          [0.62, { f: 1.7, s: -1.3 }],
          [0.8, { f: 3.5, s: -0.5 }],
          [1, { f: 6 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, jog(t)],
          [0.3, jog(t)],
          [0.38, shape({ lean: 0.1, rLeg: { hip: -0.35, knee: 0.9 } })],
          [0.46, scoop],
          [0.58, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      ),
    land = [4.1, R, -0.2],
    // the ball waits a toe's length ahead of where the scooping foot comes through
    LIFT = 0.42,
    set = touching(place(LIFT), pose(LIFT, 0), 'r', 'toe', AHEAD_OF);
  return {
    key: 'sombrero',
    seconds: 3.2,
    beat: 0.56,
    at: OUT,
    facing: AHEAD,
    hero: { place, pose },
    others: [defender('d1', { from: 5.2, to: 1.9, beat: 0.5, lunge: 0.7, up: 0.7 })],
    ball(u, { hero }) {
      const t = u * 3.2;
      if (u < 0.34) return atFeet(hero, t);
      if (u < LIFT) return arc(atFeet(hero, t), set, span(u, 0.34, LIFT - 0.03));
      if (u < 0.8) return arc(set, land, span(u, LIFT, 0.8), 2.25);
      return arc(land, atFeet(hero, t), span(u, 0.8, 0.9));
    },
    shot: { az: [-30, 4], dist: [7.8, 7.0], y: [0.6, 0.9], aim: 1.2, v: 29, h: 34 },
  };
}

/* ---- Elastico: pushed out and snapped back with the same foot ---- */
function elastico() {
  const push = shape({
      lean: 0.2,
      tilt: 0.2,
      twist: -0.3,
      lArm: { swing: 0.3, out: 0.8, elbow: 0.5 },
      rArm: { swing: -0.2, out: 0.9, elbow: 0.4 },
      lLeg: { hip: 0.15, knee: 0.5 },
      rLeg: { hip: 0.5, out: 0.5, knee: 0.4 },
    }),
    snap = shape({
      lean: 0.25,
      tilt: -0.22,
      twist: 0.35,
      lArm: { swing: -0.2, out: 0.9, elbow: 0.4 },
      rArm: { swing: 0.4, out: 0.6, elbow: 0.6 },
      lLeg: { hip: 0.2, out: 0.2, knee: 0.55 },
      rLeg: { hip: 0.55, out: -0.25, knee: 0.45 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -2.4 }],
          [0.34, { f: 0 }],
          [0.46, { f: 0.1, s: -0.25 }],
          [0.58, { f: 0.5, s: 0.5 }],
          [1, { f: 5.2, s: 1.5, yaw: 0.25 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, jog(t, 0.3)],
          [0.3, jog(t, 0.3)],
          [0.44, push],
          [0.54, snap],
          [0.66, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      );
  const pushed = touching(place(0.46), pose(0.46, 0), 'r', 'toe', RIGHT_OF),
    snapped = touching(place(0.54), pose(0.54, 0), 'r', 'toe', LEFT_OF);
  return {
    key: 'elastico',
    seconds: 2.9,
    beat: 0.5,
    at: OUT,
    facing: AHEAD,
    hero: { place, pose },
    others: [defender('d1', { from: 3.0, to: 1.5, beat: 0.46, lunge: -0.9 })],
    ball(u, { hero }) {
      const t = u * 2.9;
      if (u < 0.34) return atFeet(hero, t);
      // off the outside of the right foot, then round it and back off the inside
      if (u < 0.46) return arc(atFeet(place(0.34), 0.34 * 2.9), pushed, span(u, 0.34, 0.46));
      if (u < 0.54) return arc(pushed, snapped, span(u, 0.46, 0.54));
      return arc(snapped, atFeet(hero, t), span(u, 0.54, 0.68));
    },
    shot: { az: [-72, -96], dist: [5.9, 5.2], y: [0.6, 0.8], aim: 0.9, v: 24, h: 28 },
  };
}

/* ---- Step-over: a foot round the ball each way, then gone ---- */
function stepover() {
  const over = side => {
      const mine = side === 'r' ? 'rLeg' : 'lLeg',
        other = side === 'r' ? 'lLeg' : 'rLeg',
        sign = side === 'r' ? 1 : -1;
      return shape({
        lean: 0.22,
        tilt: sign * 0.16,
        twist: -sign * 0.25,
        lArm: { swing: 0.2, out: 0.8, elbow: 0.5 },
        rArm: { swing: 0.2, out: 0.8, elbow: 0.5 },
        [mine]: { hip: 0.75, out: 0.42, knee: 0.5 },
        [other]: { hip: 0.1, knee: 0.45 },
      });
    },
    place = u =>
      placeAt(
        [
          [0, { f: -1.9 }],
          [0.6, { f: 0.3 }],
          [1, { f: 4.6, s: -1.6, yaw: -0.3 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, jog(t, 0.2)],
          [0.16, jog(t, 0.2)],
          [0.3, over('r')],
          [0.46, over('l')],
          [0.58, over('r')],
          [0.7, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      );
  return {
    key: 'stepover',
    seconds: 2.9,
    beat: 0.46,
    at: OUT,
    facing: AHEAD,
    hero: { place, pose },
    others: [defender('d1', { from: 2.9, to: 1.7, beat: 0.52, lunge: 0.8 })],
    ball(u, { hero }) {
      const t = u * 2.9;
      // it rolls on untouched while the feet go round it
      if (u < 0.6) return fromPlayer(hero, [0.5, R, 0]);
      return arc([hero.f + 0.5, R, hero.s], atFeet(hero, t), span(u, 0.6, 0.72));
    },
    shot: { az: [-64, -100], dist: [5.8, 5.2], y: [0.55, 0.7], aim: 0.9, v: 24, h: 28 },
  };
}

/* ---- La croqueta: from one foot to the other, between two ---- */
function croqueta() {
  const from = shape({
      lean: 0.2,
      tilt: 0.14,
      lArm: { out: 0.7 },
      rArm: { out: 0.7 },
      lLeg: { hip: 0.1, out: 0.1, knee: 0.4 },
      rLeg: { hip: 0.3, out: 0.38, knee: 0.4 },
    }),
    to = shape({
      lean: 0.24,
      tilt: -0.16,
      lArm: { out: 0.8 },
      rArm: { out: 0.6 },
      lLeg: { hip: 0.35, out: 0.4, knee: 0.4 },
      rLeg: { hip: 0.05, out: 0.05, knee: 0.5 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -2.8 }],
          [0.38, { f: 0 }],
          [0.56, { f: 0.5, s: 0.95 }],
          [1, { f: 5.4, s: 1.0 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, jog(t, 0.5)],
          [0.32, jog(t, 0.5)],
          [0.42, from],
          [0.54, to],
          [0.66, sprint(t)],
          [1, sprint(t)],
        ],
        u,
      );
  const sent = touching(place(0.44), pose(0.44, 0), 'r', 'toe', LEFT_OF),
    taken = touching(place(0.54), pose(0.54, 0), 'l', 'toe', RIGHT_OF);
  return {
    key: 'croqueta',
    seconds: 2.8,
    beat: 0.48,
    at: OUT,
    facing: AHEAD,
    hero: { place, pose },
    others: [
      defender('d1', { from: 2.8, to: 1.2, s: -0.15, beat: 0.44, lunge: -0.6 }),
      defender('d2', { from: 4.6, to: 2.4, s: 2.2, beat: 0.6, lunge: 0.5 }),
    ],
    ball(u, { hero }) {
      const t = u * 2.8;
      if (u < 0.38) return atFeet(hero, t);
      // off the inside of the right foot, across him, onto the inside of the left
      if (u < 0.44) return arc(atFeet(place(0.38), 0.38 * 2.8), sent, span(u, 0.38, 0.43));
      if (u < 0.54) return arc(sent, taken, span(u, 0.44, 0.54));
      return arc(taken, atFeet(hero, t), span(u, 0.54, 0.66));
    },
    shot: { az: [-168, -136], dist: [6.6, 6.0], y: [2.1, 1.6], aim: 0.9, v: 25, h: 30 },
  };
}

/* ---- The finishes, from the penalty spot ---- */

// The keeper on his line: set, then a dive `to` metres to the trick's left (0: he stays), off at `go`.
function keeper({ to = 0, go = 0.5, high = 0.5 }) {
  const side = Math.sign(to),
    dive = shape({
      lean: 0.1,
      tilt: -side * 0.5,
      lArm: { swing: 2.6, out: 0.5, elbow: 0.2 },
      rArm: { swing: 2.6, out: 0.5, elbow: 0.2 },
      lLeg: { hip: 0.2, out: 0.3, knee: 0.5 },
      rLeg: { hip: 0.2, out: 0.3, knee: 0.5 },
    });
  return {
    role: 'keeper',
    place: u =>
      placeAt(
        [
          [0, { f: TO_GOAL - 0.5, s: 0, yaw: TURNED }],
          [go, { f: TO_GOAL - 0.5, s: 0, yaw: TURNED }],
          [go + 0.14, { f: TO_GOAL - 0.7, s: to * 0.6, yaw: TURNED, rise: high, roll: side * 0.9 }],
          [go + 0.3, { f: TO_GOAL - 0.8, s: to, yaw: TURNED, rise: 0.12, roll: side * 1.35 }],
          [1, { f: TO_GOAL - 0.8, s: to, yaw: TURNED, rise: 0.12, roll: side * 1.35 }],
        ],
        u,
      ),
    pose: (u, t) =>
      poseAt(
        [
          [0, ready(t, 0.4, 0.75)],
          [go, ready(t, 0.4, 0.75)],
          [go + 0.12, to ? dive : ready(t, 0.4, 0.75)],
          [1, to ? dive : stand(t, 0.4)],
        ],
        u,
      ),
  };
}
// A trick's point at the penalty spot ([f, y, s]) on the pitch ([x, y, z]) and back: the finishes face the goal at
// the +x end, so forward is x and the trick's left is -z (reel.js toField).
const onPitch = ([f, y, s]) => [SPOT[0] + f, y, SPOT[1] - s],
  inTrick = ([x, y, z]) => [x - SPOT[0], y, SPOT[1] - z];
/**
 * A finish: struck from `from` at `struck` of the move, over the goal line at `over` (a point on it: f = TO_GOAL) at
 * `scored`, on an arc `apex` high, and then whatever the net does with it (./net.js: the net gives and pushes it
 * back, it drops and bounces inside the goal). `wait(u)` is the ball before it is struck.
 * @returns {{ ball: (u: number) => number[], net: (u: number) => object | null }} the trick's ball, and the dents
 *   of the goal's nets (null before it is in)
 */
function finish({ seconds, wait, from, over, struck, scored, apex }) {
  const netted = nettedShot(
    { from: onPitch(from), to: onPitch(over), t0: struck * seconds, t1: scored * seconds, apex },
    PITCH.long / 2,
  );
  return {
    ball(u) {
      if (u < struck) return wait(u);
      if (u < scored) return arc(from, over, span(u, struck, scored), apex);
      return inTrick(netted.ball((u - scored) * seconds).at);
    },
    net: u => (u >= scored ? netted.dents((u - scored) * seconds) : null),
  };
}

/* Panenka: the keeper goes, and the ball floats down the middle. */
function panenka() {
  const place = u =>
      placeAt(
        [
          // he comes in a little from the left, so the foot that digs under it is in line with the ball
          [0, { f: -3.6, s: -0.9, yaw: 0.3 }],
          [0.4, { f: -0.42, s: 0.11, yaw: 0.12 }],
          [0.62, { f: -0.3, s: 0.14 }],
          [0.8, { f: 0.6, s: 0.1 }],
          [1, { f: 1.2 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, jog(t, 0.55)],
          [0.36, jog(t, 0.55)],
          [0.4, kick(0)],
          // a dig under it, not a strike: the leg stops short
          [0.5, kick(0.62)],
          [0.66, kick(0.7)],
          [0.82, celebrate(t)],
          [1, celebrate(t)],
        ],
        u,
      ),
    SECONDS = 4.4,
    STRUCK = 0.48,
    // floated down the middle, dropping under the bar; the net has the rest of the shot to let it fall and bounce
    shot = finish({
      seconds: SECONDS,
      wait: () => [0, R, 0],
      from: [0, R, 0],
      over: [TO_GOAL, 1.2, 0.1],
      struck: STRUCK,
      scored: 0.8,
      apex: 2.1,
    });
  return {
    key: 'panenka',
    seconds: SECONDS,
    beat: 0.66,
    at: SPOT,
    facing: AHEAD,
    hero: { place, pose },
    others: [keeper({ to: 2.6, go: 0.44 })],
    ball: shot.ball,
    net: shot.net,
    shot: { az: [-150, -166], dist: [8.0, 7.0], y: [1.5, 2.0], aim: 1.2, lead: 5, v: 28, h: 36, whip: 30 },
  };
}

/* Rabona: the kicking leg wraps behind the standing one. */
function rabona() {
  const wound = shape({
      lean: 0.1,
      tilt: -0.22,
      twist: 0.5,
      lArm: { swing: 0.5, out: 1.0, elbow: 0.3 },
      rArm: { swing: -0.6, out: 0.8, elbow: 0.4 },
      lLeg: { hip: 0.3, out: 0.05, knee: 0.45 },
      rLeg: { hip: -0.7, out: -0.3, knee: 1.5 },
    }),
    struck = shape({
      lean: -0.05,
      tilt: -0.3,
      twist: -0.3,
      lArm: { swing: -0.3, out: 1.1, elbow: 0.3 },
      rArm: { swing: 0.5, out: 0.8, elbow: 0.4 },
      lLeg: { hip: 0.25, out: 0.05, knee: 0.4 },
      rLeg: { hip: 0.35, out: -0.62, knee: 0.3 },
    }),
    place = u =>
      placeAt(
        [
          // the standing foot lands to the ball's right, and the other comes round behind it to the ball
          [0, { f: -3.2, s: 0.5, yaw: -0.35 }],
          [0.4, { f: -0.33, s: -0.36, yaw: -0.2 }],
          [0.7, { f: -0.23, s: -0.36, yaw: -0.1 }],
          [1, { f: 1.4, s: -0.2 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, jog(t, 0.6)],
          [0.34, jog(t, 0.6)],
          [0.44, wound],
          [0.52, struck],
          [0.7, struck],
          [0.84, celebrate(t)],
          [1, celebrate(t)],
        ],
        u,
      ),
    SECONDS = 3.8,
    shot = finish({
      seconds: SECONDS,
      wait: () => [0, R, 0],
      from: [0, R, 0],
      over: [TO_GOAL, 1.6, 2.9], // inside the post
      struck: 0.5,
      scored: 0.74,
      apex: 0.55,
    });
  return {
    key: 'rabona',
    seconds: SECONDS,
    beat: 0.52,
    at: SPOT,
    facing: AHEAD,
    hero: { place, pose },
    others: [keeper({ to: 2.0, go: 0.56, high: 0.7 })],
    ball: shot.ball,
    net: shot.net,
    shot: { az: [-128, -158], dist: [7.6, 7.0], y: [1.0, 1.6], aim: 1.2, lead: 4.5, v: 28, h: 36 },
  };
}

/* Scorpion kick: a dive forward, and the heels send the cross goalwards. */
function scorpion() {
  const dive = shape({
      lean: -0.35,
      head: -0.5,
      lArm: { swing: 2.4, out: 0.5, elbow: 0.3 },
      rArm: { swing: 2.4, out: 0.5, elbow: 0.3 },
      lLeg: { hip: -0.75, out: 0.1, knee: 1.9 },
      rLeg: { hip: -0.75, out: 0.1, knee: 1.9 },
    }),
    place = u =>
      placeAt(
        [
          [0, { f: -3.4 }],
          [0.36, { f: -1.5 }],
          [0.5, { f: -1.25, rise: 0.85, pitch: 1.3 }],
          [0.66, { f: -0.7, rise: 0.22, pitch: 1.45 }],
          [1, { f: -0.6, rise: 0.22, pitch: 1.45 }],
        ],
        u,
      ),
    pose = (u, t) =>
      poseAt(
        [
          [0, sprint(t)],
          [0.32, sprint(t)],
          [0.46, dive],
          [1, dive],
        ],
        u,
      ),
    SECONDS = 3.8,
    MET = 0.5,
    // where his heels are as the cross comes down on them: between the two, a ball's radius over them
    heel = side => touching(place(MET), pose(MET, 0), side, 'heel', ABOVE),
    heels = heel('l').map((v, i) => (v + heel('r')[i]) / 2),
    cross = [-1.5, 0.6, -15],
    shot = finish({
      seconds: SECONDS,
      wait: u => arc(cross, heels, span(u, 0, MET), 3.4),
      from: heels,
      over: [TO_GOAL, 1.5, -2.6],
      struck: MET,
      scored: 0.76,
      apex: 1.1,
    });
  return {
    key: 'scorpion',
    seconds: SECONDS,
    beat: 0.5,
    at: SPOT,
    facing: AHEAD,
    hero: { place, pose },
    others: [keeper({ to: -1.4, go: 0.58, high: 0.6 })],
    ball: shot.ball,
    net: shot.net,
    shot: { az: [-96, -128], dist: [8.4, 7.4], y: [0.8, 1.2], aim: 1.2, lead: 3.5, v: 29, h: 36 },
  };
}

const BUILD = {
  aroundworld: aroundWorld,
  rainbow,
  roulette,
  sombrero,
  elastico,
  stepover,
  croqueta,
  panenka,
  rabona,
  scorpion,
};
/** Every trick soccer's reel can show, by its skill's key. */
export const TRICK_KEYS = Object.freeze(Object.keys(BUILD));
/** What the reel shows a team that has learned none of them, and how a run ends. */
export const SHOWCASE = Object.freeze([
  'aroundworld',
  'rainbow',
  'roulette',
  'sombrero',
  'elastico',
  'panenka',
]);
export const FINISHERS = Object.freeze(['panenka', 'rabona', 'scorpion']);
/** The moment of the showcase's second trick a still frame shows: the ball over the defender's head. */
export const STILL = Object.freeze({ key: 'rainbow', r: 0.58 });
/** A trick by its key (built fresh: a trick holds no state). */
export const trick = key => BUILD[key]?.() ?? null;
/** The pitch's half sizes, in metres: a trick's bounds. A ball in the goal pushes the back net out a little. */
const NET_GIVE = 0.3;
export const BOUNDS = Object.freeze([PITCH.long / 2 + GOAL.deep + NET_GIVE, PITCH.wide / 2]);
