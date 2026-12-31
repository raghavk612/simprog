// What an athlete does while he is not going anywhere: standing at ease, set and ready, down in a lineman's stance,
// locked up with a blocker, set to throw, celebrating, in the huddle. Each is ../stage/poses.js' own pose, written
// here into a pose that already exists (a play has 22 athletes standing or set at some moment of it, sixty times a
// second: none of them may make an object). `pins` says whether his feet stay where they stand (the legs are then
// put on them, so a bounce of the knees does not slide a boot); an act whose feet leave the ground has none.
import { copyPoseInto } from './pose.js';
import * as P from '../stage/poses.js';

const ease = x => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};
const mix = (a, b, k) => a + (b - a) * k;
function limb(part, a, b, c) {
  part.swing = a;
  part.out = b;
  part.elbow = c;
  part.twist = 0;
  part.roll = 0;
}
function leg(part, hip, out, knee) {
  part.hip = hip;
  part.out = out;
  part.knee = knee;
  part.twist = 0;
  part.ankle = NaN;
  part.footRoll = 0;
}
// Everything a drawn pose does not carry, as the rig has it at rest.
function plain(out, lean, twist, tilt, head, headTurn, rise = 0) {
  out.lean = lean;
  out.twist = twist;
  out.tilt = tilt;
  out.head = head;
  out.headTurn = headTurn;
  out.headTilt = 0;
  out.rise = rise;
  out.height = NaN;
  out.moveX = 0;
  out.moveZ = 0;
  out.turn = 0;
  out.hipsX = 0;
  out.hipsY = 0;
  out.hipsZ = 0;
  out.hipsW = 1;
  return out;
}

function standInto(t, seed, out) {
  const breath = Math.sin(t * 1.7 + seed * 5.1),
    sway = Math.sin(t * 0.63 + seed * 2.7);
  plain(out, 0.03 + breath * 0.012, 0, sway * 0.025, 0, Math.sin(t * 0.41 + seed * 9.3) * 0.35);
  limb(out.lArm, 0.04 + sway * 0.03, 0.12, 0.28 + breath * 0.03);
  limb(out.rArm, 0.04 - sway * 0.03, 0.12, 0.28 - breath * 0.03);
  leg(out.lLeg, 0, 0.09, 0.05);
  leg(out.rLeg, 0, 0.09, 0.05);
  return out;
}
function readyInto(t, seed, out, wide = 0) {
  const bounce = Math.sin(t * 3.1 + seed * 4.7) * 0.03;
  plain(out, 0.42 + bounce, 0, 0, -0.32, Math.sin(t * 0.9 + seed * 3.3) * 0.25);
  limb(out.lArm, 0.55, 0.18 + wide, 1.15 - wide * 0.6);
  limb(out.rArm, 0.55, 0.18 + wide, 1.15 - wide * 0.6);
  leg(out.lLeg, 0.5 + bounce, 0.2, 0.85 + bounce * 2);
  leg(out.rLeg, 0.5 + bounce, 0.2, 0.85 + bounce * 2);
  return out;
}
function threePointInto(t, seed, out) {
  const breath = Math.sin(t * 2.2 + seed * 6.1) * 0.02;
  plain(out, 1.02 + breath, 0, 0, -0.75, 0);
  limb(out.rArm, 0.62, 0.05, 0.08);
  limb(out.lArm, 0.25, 0.2, 1.35);
  leg(out.lLeg, 1.15, 0.22, 1.75);
  leg(out.rLeg, 0.85, 0.22, 1.7);
  return out;
}
function blockInto(t, seed, out) {
  const chop = t * 9 + seed * 3;
  plain(out, 0.5 + Math.sin(t * 2.3 + seed) * 0.05, 0, 0, -0.4, 0);
  limb(out.lArm, 1.2 + Math.sin(chop * 0.5) * 0.12, 0.12, 0.75);
  limb(out.rArm, 1.2 - Math.sin(chop * 0.5) * 0.12, 0.12, 0.75);
  leg(out.lLeg, 0.5 + Math.sin(chop) * 0.16, 0.24, 0.9 + Math.max(0, Math.cos(chop)) * 0.25);
  leg(out.rLeg, 0.5 - Math.sin(chop) * 0.16, 0.24, 0.9 + Math.max(0, -Math.cos(chop)) * 0.25);
  return out;
}
function setInto(t, seed, out) {
  const bounce = Math.sin(t * 5) * 0.04;
  plain(out, 0.08, -0.45, 0, 0, 0.35);
  limb(out.rArm, 0.95, 0.25, 2.0);
  limb(out.lArm, 0.95, 0.1, 1.8);
  leg(out.lLeg, 0.25 + bounce, 0.14, 0.45 + bounce);
  leg(out.rLeg, -0.05 - bounce, 0.14, 0.4 - bounce);
  return out;
}
function celebrateInto(t, seed, out) {
  const hop = Math.abs(Math.sin(t * 5.2 + seed * 2.1));
  plain(out, -0.1, 0, 0, -0.35, 0, hop * 0.28);
  limb(out.lArm, 2.85 + Math.sin(t * 7 + seed) * 0.12, 0.4, 0.25);
  limb(out.rArm, 2.85 - Math.sin(t * 7 + seed) * 0.12, 0.4, 0.25);
  leg(out.lLeg, 0.15 + hop * 0.2, 0.06, 0.3 + hop * 0.5);
  leg(out.rLeg, 0.15 + hop * 0.2, 0.06, 0.3 + hop * 0.5);
  return out;
}
function huddleInto(t, seed, out, call = 0) {
  const bob = Math.sin(t * 2.4 + seed * 1.9) * 0.03,
    k = ease(call);
  plain(
    out,
    mix(0.62, 0.18, k) + bob,
    0,
    0,
    mix(0.2, -0.45, k),
    Math.sin(t * 0.8 + seed * 4.2) * 0.3 * (1 - k),
    k * Math.abs(Math.sin(t * 6)) * 0.08,
  );
  limb(out.lArm, 0.5, 1.25, 0.4);
  limb(out.rArm, mix(0.5, 2.45, k), mix(1.25, 0.1, k), mix(0.4, 0.15, k));
  leg(out.lLeg, 0.3 + bob, 0.16, 0.45 + bob * 2);
  leg(out.rLeg, 0.3 + bob, 0.16, 0.45 + bob * 2);
  return out;
}

/** The acts: `into(t, seed, out)` writes the pose; `pins` whether the feet stay where they stand. */
export const ACTS = Object.freeze({
  stand: Object.freeze({ into: standInto, pins: true }),
  ready: Object.freeze({ into: readyInto, pins: true }),
  keeper: Object.freeze({ into: (t, seed, out) => readyInto(t, seed, out, 0.75), pins: true }),
  threePoint: Object.freeze({ into: threePointInto, pins: true }),
  block: Object.freeze({ into: blockInto, pins: false }),
  set: Object.freeze({ into: setInto, pins: true }),
  celebrate: Object.freeze({ into: celebrateInto, pins: false }),
  huddle: Object.freeze({ into: huddleInto, pins: true }),
});
/** A drawn pose (../stage/poses.js) by name and its arguments, into `out`: what the acts above are held to. */
export const drawnInto = (name, out, ...args) => copyPoseInto(P[name](...args), out);
