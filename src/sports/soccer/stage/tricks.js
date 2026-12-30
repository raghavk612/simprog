// Soccer's title reel: the signature moves of the skill tree (../skills.js, the `flair` skills) as tricks one of the
// Kangs does on the pitch, written as data for the stage's reel (src/sports/stage/reel.js says what a trick is). The
// dribbles are done on a defender out on the pitch; the finishes are taken from the penalty spot against the keeper.
// No Three.js: node's tests sample every trick.
import { run, stand, ready, kick, celebrate } from '../../stage/poses.js';
import { shape, poseAt, placeAt, arc, span, footOf, fromPlayer } from '../../stage/reel.js';
import { PITCH, GOAL } from './pitch.js';

const AHEAD = Math.PI / 2; // the trick's forward is +x: the goal the Kangs attack
const R = 0.11; // the ball's radius
const SPOT = [PITCH.long / 2 - 11, 0], // the penalty spot
  TO_GOAL = 11,
  OUT = [8, 9]; // where the dribbles are done: the middle of the attacking half
const TURNED = Math.PI; // facing back down the trick: a defender, the keeper

const mix = (a, b, k) => a + (b - a) * k;
// The ball at a running player's feet: a touch ahead of him, nudged with his stride.
const atFeet = (place, t, lead = 0.62) => fromPlayer(place, [lead + Math.sin(t * 9) * 0.08, R, -0.06]);
// The ball under a foot of a posed player.
const onFoot = (place, pose, side, lift = 0) => {
  const [f, y, s] = footOf(pose, side);
  return fromPlayer(place, [f + 0.12, Math.max(R, y + R + lift), s]);
};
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
  const up = k =>
      shape({
        lean: -0.04,
        lArm: { swing: -0.2, out: 0.75, elbow: 0.5 },
        rArm: { swing: 0.25, out: 0.8, elbow: 0.45 },
        lLeg: { hip: 0.05, knee: 0.18 },
        rLeg: { hip: mix(0.5, 0.95, k), out: 0.06, knee: mix(1.0, 0.55, k) },
      }),
    // the right foot round the ball: out, over the top, and back in under it
    circle = a =>
      shape({
        lean: -0.06,
        tilt: 0.08,
        lArm: { swing: -0.3, out: 0.95, elbow: 0.35 },
        rArm: { swing: 0.3, out: 0.95, elbow: 0.35 },
        lLeg: { hip: 0.05, knee: 0.2 },
        rLeg: { hip: 0.95 + Math.cos(a) * 0.32, out: Math.sin(a) * 0.5, knee: 0.5 + Math.cos(a) * 0.3 },
      }),
    place = () => ({ f: 0, s: 0, yaw: -0.5, rise: 0, pitch: 0 }),
    pose = (u, t) => {
      if (u < 0.36) return up(Math.abs(Math.sin(span(u, 0, 0.36) * Math.PI * 2)));
      if (u < 0.74) return circle(span(u, 0.36, 0.74) * Math.PI * 2);
      return poseAt(
        [
          [0.74, up(1)],
          [0.9, up(0.2)],
          [1, stand(t, 0.2)],
        ],
        u,
      );
    },
    hang = [0.55, 0.82, -0.16];
  return {
    key: 'aroundworld',
    seconds: 3.3,
    beat: 0.55,
    at: OUT,
    facing: AHEAD,
    hero: { place, pose },
    others: [],
    ball(u) {
      const p = place();
      // two touches off the laces, then it hangs while the foot goes round it, and is caught and put down
      if (u < 0.36) {
        const k = (span(u, 0, 0.36) * 2) % 1;
        return fromPlayer(
          p,
          arc([0.5, 0.42, -0.16], hang, 0, 0).map((v, i) => (i === 1 ? v + k * (1 - k) * 2.2 : v)),
        );
      }
      if (u < 0.74) {
        const k = span(u, 0.36, 0.74);
        return fromPlayer(p, [hang[0], mix(0.42, 0.5, k) + Math.sin(k * Math.PI) * 0.62, hang[2]]);
      }
      const k = span(u, 0.74, 0.95);
      return fromPlayer(p, arc([hang[0], 0.5, hang[2]], [0.5, R, -0.12], k, 0.12));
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
    land = [4.6, R, -0.2];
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
      if (u < 0.42) return arc(atFeet(hero, t), [0.08, R, 0], span(u, 0.32, 0.42));
      // up the back of the standing leg, then off the heel and over
      if (u < 0.5) return arc([0.08, R, 0], [-0.3, 0.72, 0], span(u, 0.42, 0.5));
      if (u < 0.82) return arc([-0.3, 0.72, 0], land, span(u, 0.5, 0.82), 2.55);
      return arc(land, atFeet(hero, t), span(u, 0.82, 0.9));
    },
    shot: { az: [-104, -74], dist: [8.4, 7.4], y: [0.6, 0.85], aim: 1.25, v: 30, h: 34 },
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
      if (u < 0.34 || u > 0.72) return atFeet(hero, t);
      // dragged round with him under the sole: it stays a short step in front of his chest as he turns
      const k = span(u, 0.34, 0.72);
      return fromPlayer(hero, [mix(0.62, 0.3, Math.sin(k * Math.PI)), R, -0.04]);
    },
    shot: { az: [-150, -52], dist: [6.8, 6.2], y: [3.4, 1.3], aim: 0.95, v: 25, h: 30 },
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
          [0.62, { f: 1.7, s: -1.0 }],
          [0.8, { f: 3.5, s: -0.25 }],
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
    land = [4.1, R, -0.2];
  return {
    key: 'sombrero',
    seconds: 3.2,
    beat: 0.56,
    at: OUT,
    facing: AHEAD,
    hero: { place, pose },
    others: [defender('d1', { from: 5.2, to: 1.7, beat: 0.5, up: 0.7 })],
    ball(u, { hero }) {
      const t = u * 3.2;
      if (u < 0.34) return atFeet(hero, t);
      if (u < 0.42) return [0.62, R, -0.06];
      if (u < 0.8) return arc([0.62, R, -0.06], land, span(u, 0.42, 0.8), 2.25);
      return arc(land, atFeet(hero, t), span(u, 0.8, 0.9));
    },
    shot: { az: [-62, -96], dist: [7.8, 7.0], y: [0.6, 0.9], aim: 1.2, v: 29, h: 34 },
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
      if (u < 0.46) return arc([0.62, R, -0.06], [0.72, R, -0.78], span(u, 0.34, 0.46));
      if (u < 0.56) return arc([0.72, R, -0.78], [1.05, R, 0.62], span(u, 0.46, 0.56));
      return arc([1.05, R, 0.62], atFeet(hero, t), span(u, 0.56, 0.68));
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
      if (u < 0.44) return [0.6, R, -0.3];
      if (u < 0.54) return arc([0.6, R, -0.3], [0.85, R, 1.05], span(u, 0.44, 0.54));
      return arc([0.85, R, 1.05], atFeet(hero, t), span(u, 0.54, 0.66));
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
const net = s => [TO_GOAL + GOAL.deep * 0.55, 0.2, s];

/* Panenka: the keeper goes, and the ball floats down the middle. */
function panenka() {
  const place = u =>
      placeAt(
        [
          [0, { f: -3.6, s: -1.1, yaw: 0.3 }],
          [0.4, { f: -0.42, s: -0.14, yaw: 0.12 }],
          [0.62, { f: -0.3, s: -0.1 }],
          [0.8, { f: 0.6 }],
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
    over = [TO_GOAL + 0.4, 1.05, 0.1];
  return {
    key: 'panenka',
    seconds: 4.4,
    beat: 0.66,
    at: SPOT,
    facing: AHEAD,
    hero: { place, pose },
    others: [keeper({ to: 2.6, go: 0.44 })],
    ball(u) {
      if (u < 0.48) return [0, R, 0];
      if (u < 0.86) return arc([0, R, 0], over, span(u, 0.48, 0.86), 2.1);
      return arc(over, net(0.1), span(u, 0.86, 0.95));
    },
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
          [0, { f: -3.2, s: 1.2, yaw: -0.35 }],
          [0.4, { f: -0.25, s: 0.34, yaw: -0.2 }],
          [0.7, { f: -0.15, s: 0.34, yaw: -0.1 }],
          [1, { f: 1.4, s: 0.2 }],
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
    corner = [TO_GOAL + 0.3, 2.0, 3.0];
  return {
    key: 'rabona',
    seconds: 3.8,
    beat: 0.52,
    at: SPOT,
    facing: AHEAD,
    hero: { place, pose },
    others: [keeper({ to: 2.0, go: 0.56, high: 0.7 })],
    ball(u) {
      if (u < 0.5) return [0, R, 0];
      if (u < 0.82) return arc([0, R, 0], corner, span(u, 0.5, 0.82), 0.55);
      return arc(corner, net(3.0), span(u, 0.82, 0.94));
    },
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
    heels = [-0.25, 1.5, 0],
    cross = [-1.5, 0.6, -15],
    top = [TO_GOAL + 0.3, 1.7, -2.6];
  return {
    key: 'scorpion',
    seconds: 3.8,
    beat: 0.5,
    at: SPOT,
    facing: AHEAD,
    hero: { place, pose },
    others: [keeper({ to: -1.4, go: 0.58, high: 0.6 })],
    ball(u) {
      if (u < 0.5) return arc(cross, heels, span(u, 0, 0.5), 3.4);
      if (u < 0.84) return arc(heels, top, span(u, 0.5, 0.84), 1.1);
      return arc(top, net(-2.6), span(u, 0.84, 0.95));
    },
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
/** The pitch's half sizes, in metres: a trick's bounds. */
export const BOUNDS = Object.freeze([PITCH.long / 2 + GOAL.deep, PITCH.wide / 2]);
