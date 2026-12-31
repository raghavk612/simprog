// The stage athletes' motion capture (src/sports/stage/mocap): that the clips load and sample, that a cycle goes
// round without a seam and without a foot sliding, that every angle is one a body can make and nothing of him is
// under the ground, that he falls as things fall whenever nothing holds him up, that a cycle's steps are a person's
// for its speed, that a mirrored clip is the same clip left for right, and that the rig is posed where the plain
// sums say. What a clip looks like is looked at in the browser (scripts/mocap/sheets.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as P from '../src/sports/stage/poses.js';
import { buildAthlete } from '../src/sports/stage/athlete.js';
import { soccerLook, footballLook, teamPalettes } from '../src/sports/stage/kit.js';
import { CLIPS } from '../src/sports/stage/mocap/clips.js';
import {
  CREDIT,
  clipInfo,
  clipNames,
  clipsReady,
  installClips,
  mirrorPose,
  sampleClip,
  sampleCycle,
} from '../src/sports/stage/mocap/sample.js';
import { loadClips } from '../src/sports/stage/mocap/load.js';
import { placeRig, poseRig, rootOf } from '../src/sports/stage/mocap/rig.js';
import { mixPoses, tucked, wholePose } from '../src/sports/stage/mocap/blend.js';
import { ballAngles, ballQuaternion } from '../src/sports/stage/mocap/ball.js';
import {
  RIG,
  clearance,
  footDown,
  heightOf,
  jointsOf,
  footSlip,
  onGround,
} from '../src/sports/stage/mocap/skeleton.js';

const CLIPS_FILE = new URL('../src/sports/stage/mocap/clips.js', import.meta.url);
const PROBE = JSON.parse(fs.readFileSync(new URL('./fixtures/mocapProbe.json', import.meta.url), 'utf8'));
const MAX_DATA_KB = 256; // the clips' file, as JavaScript text
const NEEDED = ['jog', 'run', 'runFast', 'sprint']; // what a play cannot do without, slowest first
const LIMBS = ['lArm', 'rArm', 'lLeg', 'rLeg'];
const STEPS = 48; // moments of a clip looked at
// The widest a joint goes in any clip, in radians (a little past what an athlete's does: the capture has some noise).
const LIMITS = {
  lean: [-0.75, 1.75],
  twist: [-1.1, 1.1],
  tilt: [-0.8, 0.8],
  head: [-1.5, 1.5],
  headTurn: [-1.6, 1.6],
  headTilt: [-1.0, 1.0],
  arm: { elbow: [-0.02, 2.75] },
  leg: { knee: [-0.02, 2.75], ankle: [-1.5, 1.6], footRoll: [-0.51, 0.51] },
  thighFromDown: 2.7, // a thigh against the pelvis' own "down": a knee to the chest is about 2.4
  thighTwist: 1.75, // a thigh turned about itself, from the straightest way to where it points
};
const SLIDE_M = 0.012; // a planted foot's grounded part stays this near where it stood
const UNDER_M = 0.012; // and nothing of him is further under the ground than this
// In the air: nothing of him within AIR_M of the ground, for AIR_S or longer (a shorter spell is too few frames to
// read a fall from). There his centre of mass falls at FALL m/s^2: 9.81, give or take what a few frames, a body
// of other proportions and joints for a centre of mass allow. A clip played at the wrong rate reads 2.5 or 39.
const AIR_M = 0.015,
  AIR_S = 0.075,
  FALL = [7, 14];
const FLIES = [
  'jog',
  'run',
  'runFast',
  'sprint',
  'leap',
  'jump',
  'jumpHigh',
  'diveRoll',
  'backflip',
  'fallFront',
];
// What a person's legs do at a speed, from docs/sport-mocap.md's sources: steps a second against metres a second,
// for runners from a jog to a sprint; a cycle is within STEP_BAND of it, and of the step length that goes with it.
const CADENCE = [
  [2.5, 2.69],
  [3.5, 2.86],
  [4.5, 3.06],
  [6.3, 3.4],
  [7.3, 3.8],
  [8.44, 4.14],
  [9.37, 4.34],
];
const STEP_BAND = [0.8, 1.25];
const WALK = { below: 2.2, cadence: [1.3, 2.4], step: [0.4, 1.0] }; // m/s, steps/s, m: a walk, forwards or back
const SPRINT = {
  speed: 6.5, // m/s at least
  stride: [3.6, 4.2], // m a turn
  cadence: [3.6, 4.3], // steps a second
  flight: 0.4, // of each step in the air, at least
  thigh: [0.98, 1.35], // radians the thigh drives forward to, from straight down
  knee: [2.1, 2.5], // the swinging knee's fold
  lean: [0.1, 0.24], // the trunk's lean
  grounded: 0.01, // m: a sole nearer the ground than this is on it
};
const KNEE_LEAST = 0.1; // radians: a running leg never goes dead straight

/** The pose at moment `i` of STEPS of a clip. */
const moment = (name, i, options) => {
  const info = clipInfo(name);
  return info.loop
    ? sampleCycle(name, i / STEPS, options)
    : sampleClip(name, (i / (STEPS - 1)) * info.duration, options);
};
/** Every number of a pose, by path ('lLeg.knee'). */
const numbers = pose =>
  Object.entries(pose).flatMap(([key, value]) =>
    LIMBS.includes(key) ? Object.entries(value).map(([k, v]) => [`${key}.${k}`, v]) : [[key, value]],
  );
const near = (a, b, tolerance, what) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${what}: ${a} against ${b} (within ${tolerance})`);
const within = (value, [lo, hi], what) =>
  assert.ok(value >= lo && value <= hi, `${what} is ${value.toFixed(3)}, outside ${lo} to ${hi}`);
const loops = () => clipNames().filter(name => clipInfo(name).loop);
const middle = (a, b) => (a[1] + b[1]) / 2;
/** The height of his centre of mass, near enough: the joints weighted by what of him lies between them
 *  (assets-src/mocap/rig.py's mass_height weighs the same way). */
function massHeight(pose) {
  const at = jointsOf(pose);
  let y = at.hips[1] * 0.2 + at.belly[1] * 0.15 + at.chest[1] * 0.15 + at.head[1] * 0.08;
  for (const s of 'lr')
    y +=
      middle(at[`${s}Hip`], at[`${s}Knee`]) * 0.1 +
      middle(at[`${s}Knee`], at[`${s}Ankle`]) * 0.045 +
      at[`${s}Ankle`][1] * 0.015 +
      middle(at[`${s}Shoulder`], at[`${s}Elbow`]) * 0.028 +
      middle(at[`${s}Elbow`], at[`${s}Hand`]) * 0.022;
  return y;
}
/** What `height(t)` falls at between two times, m/s^2: twice the square term of the parabola that fits it best. */
function fallOf(height, from, to, samples = 48) {
  const sums = [0, 0, 0, 0, 0],
    ys = [0, 0, 0];
  for (let i = 0; i <= samples; i++) {
    const x = ((to - from) * i) / samples,
      y = height(from + x);
    sums.forEach((_, k) => (sums[k] += x ** k));
    ys.forEach((_, k) => (ys[k] += y * x ** k));
  }
  const [s0, s1, s2, s3, s4] = sums,
    det = s4 * (s2 * s0 - s1 * s1) - s3 * (s3 * s0 - s1 * s2) + s2 * (s3 * s1 - s2 * s2),
    square =
      (ys[2] * (s2 * s0 - s1 * s1) - s3 * (ys[1] * s0 - s1 * ys[0]) + s2 * (ys[1] * s1 - s2 * ys[0])) / det;
  return -2 * square;
}
/** The spells of a clip in which `up(pose)` holds, [from, to] seconds, looked for at four times its frames a second
 *  (a cycle's that run over its end are followed round). */
function spells(name, up) {
  const info = clipInfo(name),
    step = 1 / (info.fps * 4),
    count = Math.round(info.duration / step),
    last = info.loop ? 2 * count : count,
    out = [];
  let start = null;
  for (let i = 0; i <= last; i++) {
    const is = i < last && up(sampleClip(name, i * step));
    if (is && start === null) start = i;
    if (!is && start !== null) {
      if (start > 0 && start < count && i < last) out.push([start * step, i * step]);
      start = null;
    }
  }
  return out;
}
const airborne = name => spells(name, pose => clearance(pose) > AIR_M).filter(([a, b]) => b - a >= AIR_S);
/** The steps a second a person takes at a speed (CADENCE, a straight line between its rows). */
function cadenceAt(speed) {
  const i = Math.max(
      1,
      Math.min(
        CADENCE.length - 1,
        CADENCE.findIndex(([v]) => v >= speed),
      ),
    ),
    [v0, c0] = CADENCE[i - 1],
    [v1, c1] = CADENCE[i];
  return c0 + ((c1 - c0) * (Math.min(Math.max(speed, CADENCE[0][0]), CADENCE.at(-1)[0]) - v0)) / (v1 - v0);
}

test('before the clips are given, a sample is null and nothing is listed', () => {
  assert.equal(clipsReady(), false);
  assert.equal(sampleClip('run', 0), null);
  assert.equal(sampleCycle('run', 0), null);
  assert.equal(clipInfo('run'), null);
  assert.deepEqual(clipNames(), []);
});

test('the clips load: loadClips brings the data once, and every clip samples to whole numbers', async () => {
  assert.equal(await loadClips(), true);
  assert.equal(clipsReady(), true);
  assert.equal(await loadClips(), true, 'a second call');
  installClips(CLIPS); // the static way gives the same clips
  const names = clipNames();
  for (const name of NEEDED) assert.ok(names.includes(name), `the ${name} clip`);
  for (const name of names) {
    const info = clipInfo(name);
    assert.ok(info.duration > 0.2 && info.frames >= 8, `${name} has a length`);
    assert.match(info.source.trial, /^\d+_\d+$/, `${name} names its CMU trial`);
    assert.ok(info.about.length > 8, `${name} says what it is`);
    for (let i = 0; i < STEPS; i++)
      for (const [key, value] of numbers(moment(name, i)))
        assert.ok(Number.isFinite(value), `${name} ${key} at moment ${i} is ${value}`);
  }
  assert.equal(sampleClip('no such clip', 0), null);
  assert.equal(clipInfo('no such clip'), null);
  assert.match(CREDIT, /mocap\.cs\.cmu\.edu.*NSF EIA-0196217/);
});

test('the clips fit their budget', () => {
  const kb = fs.statSync(CLIPS_FILE).size / 1024;
  assert.ok(kb <= MAX_DATA_KB, `clips.js is ${kb.toFixed(0)} KB (at most ${MAX_DATA_KB})`);
});

test('the sampler reads the packed clips as the builder wrote them', () => {
  // assets-src/mocap/build_clips.py unpacks what it packed and writes where that puts a few joints
  for (const [name, { frames, joints }] of Object.entries(PROBE)) {
    const info = clipInfo(name);
    assert.ok(info, `${name} is in the probe and in the clips`);
    frames.forEach((frame, i) => {
      const pose = info.loop ? sampleCycle(name, frame / info.frames) : sampleClip(name, frame / info.fps),
        at = jointsOf(pose);
      for (const [joint, places] of Object.entries(joints))
        places[i].forEach((v, axis) =>
          near(at[joint][axis], v, 0.002, `${name} frame ${frame} ${joint}[${axis}]`),
        );
    });
  }
  assert.deepEqual(
    Object.keys(PROBE).sort(),
    Object.keys(CLIPS).sort(),
    'the probe covers every clip of the file',
  );
});

test('a pose has poses.js’ shape, so setPose and poses.js’ blend take it', () => {
  const pose = sampleCycle('run', 0.3),
    rest = P.rest();
  for (const key of Object.keys(rest))
    if (LIMBS.includes(key))
      for (const k of Object.keys(rest[key])) assert.equal(typeof pose[key][k], 'number');
    else assert.equal(typeof pose[key], 'number', key);
  // rise is what setPose adds to its own height to reach the capture's
  near(
    Math.max(P.legReach(pose.lLeg), P.legReach(pose.rLeg)) + pose.rise,
    pose.height,
    1e-9,
    'the height by rise',
  );
  const half = P.blend(pose, sampleCycle('run', 0.4), 0.5);
  for (const [key, value] of numbers(half)) assert.ok(Number.isFinite(value), `blended ${key}`);
  const rig = buildAthlete(soccerLook(teamPalettes('Juanita').kangs));
  rig.setPose(pose);
  near(rig.joints.body.position.y, pose.height, 1e-9, 'setPose stands him at the capture’s height');
});

test('a cycle goes round without a seam, and its time and stride make its speed', () => {
  assert.ok(loops().length >= 4);
  for (const name of loops()) {
    const info = clipInfo(name),
      a = numbers(sampleCycle(name, 0)),
      b = new Map(numbers(sampleCycle(name, 1))),
      before = new Map(numbers(sampleCycle(name, 1 - 0.25 / info.frames))),
      after = new Map(numbers(sampleCycle(name, 0.25 / info.frames)));
    for (const [key, value] of a) {
      assert.equal(value, b.get(key), `${name} ${key} at phase 1 is phase 0`);
      // half a frame apart across the seam: no more than a fast limb moves in half a frame
      near(before.get(key), after.get(key), 0.16, `${name} ${key} across the seam`);
    }
    assert.deepEqual(sampleCycle(name, 2.25), sampleCycle(name, 0.25), `${name} takes any phase`);
    assert.deepEqual(sampleCycle(name, -0.75), sampleCycle(name, 0.25), `${name} takes a phase before 0`);
    const byTime = new Map(numbers(sampleClip(name, info.duration * 1.5)));
    for (const [key, value] of numbers(sampleCycle(name, 0.5)))
      near(byTime.get(key), value, 1e-9, `${name} ${key} by time`);
    assert.ok(info.stride > 1 && info.stride < 5, `${name} stride ${info.stride}`);
    near(info.speed, info.stride / info.duration, 1e-9, `${name} speed`);
    assert.ok(info.speed > 0.8 && info.speed < 10.5, `${name} goes at ${info.speed.toFixed(1)} m/s`);
    // the anchor carries him: the pelvis only sways about it
    for (let i = 0; i < STEPS; i++) {
      const pose = moment(name, i);
      within(pose.moveX, [-0.08, 0.08], `${name} sway`);
      within(pose.moveZ, [-0.08, 0.08], `${name} surge`);
      assert.equal(pose.turn, 0, `${name} keeps its heading`);
    }
  }
  const speeds = NEEDED.map(name => clipInfo(name).speed);
  speeds
    .slice(1)
    .forEach((speed, i) =>
      assert.ok(speed > speeds[i] + 0.3, `${NEEDED[i + 1]} is faster than ${NEEDED[i]}: ${speeds}`),
    );
});

test('a cycle starts as the left foot lands, and driven by distance no foot slides', () => {
  for (const name of loops()) {
    const info = clipInfo(name),
      way = info.back ? -1 : 1,
      fine = info.frames * 4;
    assert.ok(info.contacts.l.length && info.contacts.r.length, `${name} has both feet down in turn`);
    // a contact is the time a foot is held still: it lands at phase 0 and is held within a few frames of that
    near(info.contacts.l[0][0], 0, 3.5 / info.fps, `${name}: the left foot lands at phase 0`);
    assert.ok(footDown(sampleCycle(name, 0.02), 'l')[1] < 0.03, `${name}: the left foot is down just after`);
    for (const side of 'lr')
      for (const [from, to] of info.contacts[side]) {
        // how far the grounded part strays over the ground, the anchor having run phase * stride
        const first = Math.ceil((from / info.duration) * fine),
          last = Math.floor((to / info.duration) * fine) - 4,
          path = [[0, 0]];
        for (let i = first; i < last; i++) {
          const [x, z] = footSlip(sampleCycle(name, i / fine), sampleCycle(name, (i + 1) / fine), side),
            at = path.at(-1);
          path.push([at[0] + x, at[1] + z + (way * info.stride) / fine]);
        }
        assert.ok(path.length > 8, `${name} ${side}: a contact long enough to check`);
        const mean = [0, 1].map(k => path.reduce((sum, s) => sum + s[k], 0) / path.length),
          strays = Math.max(...path.map(s => Math.hypot(s[0] - mean[0], s[1] - mean[1])));
        assert.ok(
          strays <= SLIDE_M,
          `${name} ${side} foot slides ${(strays * 1000).toFixed(1)} mm in contact`,
        );
      }
  }
});

test('every angle is one a body can make, the pelvis’ turn is a unit turn, and he is not under the ground', () => {
  for (const name of clipNames())
    for (let i = 0; i < STEPS; i++) {
      const pose = moment(name, i),
        at = `${name} at moment ${i}`;
      for (const key of ['lean', 'twist', 'tilt', 'head', 'headTurn', 'headTilt'])
        within(pose[key], LIMITS[key], `${at}: ${key}`);
      for (const limb of LIMBS) {
        const part = pose[limb];
        for (const [key, range] of Object.entries(LIMITS[limb.endsWith('Arm') ? 'arm' : 'leg']))
          within(part[key], range, `${at}: ${limb}.${key}`);
        // swing (or hip), out and twist are one turn read as three angles: `out` stays within a right angle, and
        // what a body cannot do is said of the turn itself, not of the angles
        within(part.out, [-Math.PI / 2, Math.PI / 2], `${at}: ${limb}.out`);
        if (limb.endsWith('Leg')) {
          const fromDown = Math.acos(Math.cos(part.out) * Math.cos(part.hip)),
            [, y, , w] = ballQuaternion(-part.hip, part.out, part.twist),
            about = 2 * Math.atan2(y, w),
            twist = about - 2 * Math.PI * Math.round(about / (2 * Math.PI));
          assert.ok(
            fromDown <= LIMITS.thighFromDown,
            `${at}: ${limb} is ${fromDown.toFixed(2)} from straight down`,
          );
          assert.ok(
            Math.abs(twist) <= LIMITS.thighTwist,
            `${at}: ${limb} is turned ${twist.toFixed(2)} about itself`,
          );
        }
      }
      near(
        Math.hypot(pose.hipsX, pose.hipsY, pose.hipsZ, pose.hipsW),
        1,
        1e-9,
        `${at}: the pelvis’ quaternion`,
      );
      within(pose.height, [0.1, 1.9], `${at}: the hips’ height`);
      assert.ok(
        clearance(pose) >= -UNDER_M,
        `${at}: ${(clearance(pose) * 1000).toFixed(1)} mm under the ground`,
      );
    }
});

test('whenever nothing of him is on the ground he falls as things fall', () => {
  // every clip: a spell in the air is a flight, never a hover
  for (const name of clipNames())
    for (const [from, to] of airborne(name)) {
      const fall = fallOf(t => massHeight(sampleClip(name, t)), from, to);
      within(fall, FALL, `${name} in the air from ${from.toFixed(2)} to ${to.toFixed(2)} s: his fall, m/s²`);
    }
  // and the clips that leave the ground do
  for (const name of FLIES) {
    assert.ok(clipInfo(name), `${name} is a clip`);
    assert.ok(airborne(name).length >= 1, `${name} has a spell in the air long enough to read`);
  }
  for (const name of loops().filter(n => clipInfo(n).speed > 2.5))
    assert.equal(airborne(name).length, 2, `${name}: a run is in the air twice a turn`);
});

test('a flight’s marks are where the clip leaves the ground and where it first touches it again', () => {
  const MOMENT = 0.06, // seconds inside a flight by which he is clear of the ground,
    JUST = 0.03, // and outside it by which he is on it
    ON = 0.01,
    CLEAR = 0.02;
  let flights = 0;
  for (const name of clipNames().filter(n => !clipInfo(n).loop)) {
    const { marks } = clipInfo(name),
      down = marks.land ?? marks.impact ?? marks.hands,
      at = t => clearance(sampleClip(name, t));
    if (marks.takeoff !== undefined) {
      assert.ok(down > marks.takeoff, `${name} comes down after it takes off`);
      assert.ok(at(marks.takeoff - JUST) < ON, `${name}: on the ground just before its takeoff`);
      assert.ok(at(marks.takeoff + MOMENT) > CLEAR, `${name}: in the air just after its takeoff`);
      if (marks.apex !== undefined)
        assert.ok(marks.apex > marks.takeoff && marks.apex < down, `${name}: its apex is in the flight`);
    }
    if (down !== undefined) {
      assert.ok(at(down - MOMENT) > CLEAR, `${name}: in the air just before it comes down`);
      assert.ok(at(down + JUST) < ON, `${name}: on the ground just after`);
      flights++;
    }
  }
  assert.ok(flights >= 8, `${flights} clips say when they come down`);
});

test('a cycle steps as a person does at its speed, and no running leg goes dead straight', () => {
  for (const name of loops()) {
    const info = clipInfo(name),
      cadence = 2 / info.duration,
      step = info.stride / 2,
      what = `${name} at ${info.speed.toFixed(2)} m/s`;
    if (info.speed < WALK.below) {
      within(cadence, WALK.cadence, `${what}: steps a second`);
      within(step, WALK.step, `${what}: a step's length`);
    } else {
      const usual = cadenceAt(info.speed);
      within(
        cadence / usual,
        STEP_BAND,
        `${what}: its ${cadence.toFixed(2)} steps a second against ${usual.toFixed(2)}`,
      );
      within(
        step / (info.speed / usual),
        STEP_BAND,
        `${what}: its ${step.toFixed(2)} m step against the usual`,
      );
      within(step, [0.8, 2.3], `${what}: a step's length`);
    }
    for (let i = 0; i < info.frames * 2; i++) {
      const pose = sampleCycle(name, i / (info.frames * 2));
      for (const side of ['lLeg', 'rLeg'])
        assert.ok(
          pose[side].knee >= KNEE_LEAST,
          `${what}: ${side} is straight (${pose[side].knee.toFixed(3)})`,
        );
    }
  }
  const back = clipInfo('backpedal');
  assert.equal(back.back, true, 'backpedal goes backwards');
  assert.ok(back.speed <= WALK.below, `backpedal is a walk backwards: ${back.speed.toFixed(2)} m/s`);
});

test('the sprint is a sprint: fast, long, mostly in the air, knees high, and says it was made', () => {
  const info = clipInfo('sprint'),
    cadence = 2 / info.duration,
    fine = info.frames * 8,
    thigh = { l: [], r: [] },
    knee = { l: [], r: [] },
    lean = [];
  let inAir = 0;
  for (let i = 0; i < fine; i++) {
    const pose = sampleCycle('sprint', i / fine),
      at = jointsOf(pose),
      up = [at.neck[1] - at.spine[1], at.neck[2] - at.spine[2]];
    for (const s of 'lr') {
      thigh[s].push(Math.atan2(at[`${s}Knee`][2] - at[`${s}Hip`][2], at[`${s}Hip`][1] - at[`${s}Knee`][1]));
      knee[s].push(pose[`${s}Leg`].knee);
    }
    lean.push(Math.atan2(up[1], up[0]));
    const lowest = Math.min(...['lHeel', 'lToe', 'rHeel', 'rToe'].map(part => at[part][1]));
    if (lowest > SPRINT.grounded) inAir++;
  }
  assert.ok(info.speed >= SPRINT.speed, `it goes at ${info.speed.toFixed(2)} m/s`);
  assert.ok(info.speed > clipInfo('runFast').speed * 1.5, 'half as fast again as the fastest run captured');
  within(info.stride, SPRINT.stride, 'its stride');
  within(cadence, SPRINT.cadence, 'its steps a second');
  assert.ok(
    cadence < (2 / clipInfo('runFast').duration) * 1.45,
    'faster by its stride, not by quick little steps',
  );
  assert.ok(inAir / fine >= SPRINT.flight, `in the air ${((100 * inAir) / fine).toFixed(0)}% of each step`);
  for (const s of 'lr') {
    within(Math.max(...thigh[s]), SPRINT.thigh, `the ${s} thigh's drive`);
    within(Math.max(...knee[s]), SPRINT.knee, `the ${s} knee's fold`);
  }
  within(lean.reduce((sum, v) => sum + v, 0) / fine, SPRINT.lean, 'the trunk’s lean');
  assert.ok(Math.max(...lean) - Math.min(...lean) < 0.15, 'which stays steady');
  assert.match(info.about, /made from runFast, not captured/);
  assert.equal(info.source.trial, clipInfo('runFast').source.trial, 'and names the trial it was made from');
});

test('a one-shot holds its ends, says where it leaves him and when its feet are down', () => {
  const shots = clipNames().filter(name => !clipInfo(name).loop);
  assert.ok(shots.length >= 2);
  for (const name of shots) {
    const info = clipInfo(name),
      first = sampleClip(name, 0),
      last = sampleClip(name, info.duration);
    assert.deepEqual(sampleClip(name, -1), first, `${name} before its start`);
    assert.deepEqual(sampleClip(name, info.duration + 5), last, `${name} after its end`);
    assert.deepEqual(sampleCycle(name, 1), last, `${name} by phase`);
    near(first.moveX, 0, 0.002, `${name} starts over its anchor`);
    near(first.moveZ, 0, 0.002, `${name} starts over its anchor`);
    near(last.moveX, info.travel.x, 0.002, `${name} travel x`);
    near(last.moveZ, info.travel.z, 0.002, `${name} travel z`);
    near(last.turn, info.travel.turn, 0.002, `${name} travel turn`);
    for (const [mark, at] of Object.entries(info.marks))
      assert.ok(at >= 0 && at <= info.duration, `${name}: ${mark} is inside the clip`);
    for (const side of 'lr')
      for (const [from, to] of info.contacts[side])
        assert.ok(from >= 0 && to > from && to <= info.duration + 0.02);
  }
});

test('a fall ends on the ground and a get-up ends standing', () => {
  for (const name of clipNames().filter(n => /^fall/.test(n))) {
    const info = clipInfo(name),
      start = sampleClip(name, 0),
      end = sampleClip(name, info.duration);
    assert.ok(start.height > 0.8, `${name} starts on his feet (${start.height.toFixed(2)} m)`);
    assert.ok(end.height < 0.35, `${name} ends down (${end.height.toFixed(2)} m)`);
    assert.ok(jointsOf(end).head[1] < 0.5, `${name}: his head is down too`);
    assert.ok(
      clearance(end) > -UNDER_M && clearance(end) < 0.03,
      `${name}: he lies on the ground, not in or over it`,
    );
    assert.ok(info.marks.impact > 0, `${name} says when he hits the ground`);
  }
  for (const name of clipNames().filter(n => /^getUp/.test(n))) {
    const info = clipInfo(name);
    assert.ok(sampleClip(name, 0).height < 0.35, `${name} starts down`);
    assert.ok(sampleClip(name, info.duration).height > 0.7, `${name} ends up`);
  }
});

test('mirroring swaps left and right, twice is the pose again, and a mirrored cycle still starts on the left foot', () => {
  const flipped = joints =>
    Object.fromEntries(
      Object.entries(joints).map(([name, [x, y, z]]) => [
        /^[lr][A-Z]/.test(name) ? (name[0] === 'l' ? 'r' : 'l') + name.slice(1) : name,
        [-x, y, z],
      ]),
    );
  for (const name of clipNames()) {
    const info = clipInfo(name);
    for (let i = 0; i < STEPS; i += 5) {
      const pose = moment(name, i),
        mirrored = mirrorPose(pose);
      assert.deepEqual(mirrorPose(mirrored), pose, `${name}: mirrored twice`);
      near(heightOf(mirrored), heightOf(pose), 1e-12, `${name}: the mirror stands as high`);
      // every joint is where its opposite was, across the athlete's middle
      const want = flipped(jointsOf(pose)),
        got = jointsOf(mirrored);
      for (const [joint, place] of Object.entries(want))
        place.forEach((v, axis) => near(got[joint][axis], v, 1e-9, `${name} mirrored ${joint}[${axis}]`));
      // a mirrored cycle is half a turn on, so that it too starts on the left foot
      const asked = moment(name, i, { mirror: true });
      assert.deepEqual(
        asked,
        info.loop ? mirrorPose(sampleCycle(name, i / STEPS + 0.5)) : mirrored,
        `${name} mirror option`,
      );
    }
    if (info.loop)
      assert.ok(
        footDown(sampleCycle(name, 0.02, { mirror: true }), 'l')[1] < 0.03,
        `${name} mirrored: the left foot is down at phase 0`,
      );
  }
  // a drawn pose mirrors too, and gains nothing it did not have
  const drawn = mirrorPose(P.kick(0.5));
  assert.equal(drawn.lLeg.hip, P.kick(0.5).rLeg.hip);
  assert.equal('hipsW' in drawn, false);
});

test('poseRig puts the built figure’s joints where the plain sums say, for both sports', () => {
  const team = teamPalettes('Juanita').kangs;
  for (const look of [soccerLook(team), footballLook(team)]) {
    const rig = buildAthlete(look),
      { joints } = rig,
      world = node => {
        node.updateWorldMatrix(true, false);
        return node.matrixWorld.elements.slice(12, 15);
      };
    for (const name of clipNames())
      for (let i = 0; i < STEPS; i += 7) {
        const pose = moment(name, i),
          want = jointsOf(pose, { shoulderX: look.shoulder });
        poseRig(joints, pose);
        const got = {
          hips: world(joints.body),
          spine: world(joints.spine),
          neck: world(joints.neck),
          lShoulder: world(joints.lArm.shoulder),
          rElbow: world(joints.rArm.elbow),
          lHip: world(joints.lLeg.hip),
          rKnee: world(joints.rLeg.knee),
          lAnkle: world(joints.lLeg.ankle),
          rAnkle: world(joints.rLeg.ankle),
        };
        for (const [joint, place] of Object.entries(got))
          place.forEach((v, axis) =>
            near(v, want[joint][axis], 1e-6, `${look.sport} ${name} ${joint}[${axis}]`),
          );
        // the sole's end, through the ankle's own turn
        const toe = joints.lLeg.ankle.localToWorld(
          joints.lLeg.ankle.position.clone().set(0, -P.BONES.foot, RIG.toe),
        );
        toe
          .toArray()
          .forEach((v, axis) => near(v, want.lToe[axis], 1e-6, `${look.sport} ${name} lToe[${axis}]`));
      }
  }
});

test('poseRig poses a drawn pose exactly as setPose does, and undoes a mocap pose’s extras', () => {
  const look = soccerLook(teamPalettes('Juanita').kangs),
    plain = buildAthlete(look),
    full = buildAthlete(look),
    matrices = rig => {
      rig.root.updateMatrixWorld(true);
      const out = [];
      rig.root.traverse(o => out.push(...o.matrixWorld.elements));
      return out;
    };
  poseRig(full.joints, sampleClip('fallBack', 1.2)); // lying down: the pelvis turned, moved and lowered
  for (const pose of [
    P.rest(),
    P.run(1.1, 1),
    P.kick(0.6),
    P.throwing(0.4),
    P.ready(2, 1),
    P.celebrate(0.7),
  ]) {
    plain.setPose(pose);
    poseRig(full.joints, pose);
    const a = matrices(plain),
      b = matrices(full);
    assert.equal(a.length, b.length);
    a.forEach((v, i) => near(b[i], v, 1e-12, `matrix element ${i}`));
  }
});

test('the plain sums agree with setPose for a drawn pose', () => {
  const look = soccerLook(teamPalettes('Juanita').kangs),
    rig = buildAthlete(look),
    pose = P.kick(0.3);
  rig.setPose(pose);
  rig.root.updateMatrixWorld(true);
  const want = jointsOf(pose, { shoulderX: look.shoulder });
  for (const [joint, node] of [
    ['hips', rig.joints.body],
    ['rAnkle', rig.joints.rLeg.ankle],
    ['lElbow', rig.joints.lArm.elbow],
  ])
    node.matrixWorld.elements
      .slice(12, 15)
      .forEach((v, axis) => near(v, want[joint][axis], 1e-9, `${joint}[${axis}]`));
  near(heightOf(pose), rig.joints.body.position.y, 1e-12, 'heightOf');
});

test('mixPoses eases between drawn and mocap poses without losing the extras or leaving the ground', () => {
  const drawn = P.run(0.8, 1),
    lying = sampleClip('fallBack', 1.4),
    whole = wholePose(drawn);
  assert.deepEqual(mixPoses(drawn, lying, 0), whole);
  assert.deepEqual(mixPoses(drawn, lying, 1), wholePose(lying));
  assert.deepEqual(wholePose(lying), lying, 'a mocap pose is whole already');
  near(whole.height, heightOf(drawn), 1e-12, 'a drawn pose’s height is setPose’s');
  near(
    whole.lLeg.ankle,
    -Math.max(-0.5, Math.min(0.6, drawn.lLeg.hip - drawn.lLeg.knee)),
    1e-12,
    'its ankle too',
  );
  for (let k = 0.1; k < 1; k += 0.1) {
    const pose = mixPoses(drawn, lying, k);
    for (const [key, value] of numbers(pose)) assert.ok(Number.isFinite(value), `${key} at ${k}`);
    near(Math.hypot(pose.hipsX, pose.hipsY, pose.hipsZ, pose.hipsW), 1, 1e-12, 'a unit turn');
    near(Math.max(P.legReach(pose.lLeg), P.legReach(pose.rLeg)) + pose.rise, pose.height, 1e-12, 'rise');
    assert.ok(pose.height < whole.height && pose.height > lying.height, 'between the two heights');
  }
  assert.equal(drawn.hipsW, undefined, 'the poses given are not changed');
  // the pelvis turns the short way round: a pose and the same pose with its quaternion negated are one pose
  const negated = {
      ...lying,
      hipsX: -lying.hipsX,
      hipsY: -lying.hipsY,
      hipsZ: -lying.hipsZ,
      hipsW: -lying.hipsW,
    },
    mid = mixPoses(lying, negated, 0.5);
  near(Math.abs(mid.hipsW), Math.abs(lying.hipsW), 1e-12, 'no turn between a turn and itself');
});

test('onGround lifts a pose that is through the ground and leaves one that is not', () => {
  const standing = onGround(sampleCycle('jog', 0.25)),
    sunk = { ...standing, height: standing.height - 0.2, rise: standing.rise - 0.2 };
  assert.equal(onGround(standing), standing, 'a pose on the ground comes back as it is');
  assert.ok(clearance(sunk) < -0.15);
  const lifted = onGround(sunk);
  near(clearance(lifted), 0, 1e-9, 'lifted to the ground');
  near(lifted.rise - sunk.rise, lifted.height - sunk.height, 1e-12, 'rise follows the height');
  assert.equal(sunk.height, standing.height - 0.2, 'the pose given is not changed');
  // a drawn pose, which has no height of its own, is lifted through its rise
  const drawn = { ...P.ready(0, 0), rise: -0.3 },
    up = onGround(drawn);
  near(clearance(up), 0, 1e-9, 'a drawn pose lifted');
  near(up.height, heightOf(up), 1e-12, 'and its height says so');
});

test('footSlip is nothing for a foot that rolls or stands, and the drag of one that is dragged', () => {
  // a planted foot of a cycle, the anchor running on: what the sole's grounded part moves is the anchor's run back
  const info = clipInfo('run'),
    [from, to] = info.contacts.l[0],
    a = (from + (to - from) * 0.3) / info.duration,
    b = (from + (to - from) * 0.6) / info.duration,
    steps = 24;
  let x = 0,
    z = 0;
  for (let i = 0; i < steps; i++) {
    const [dx, dz] = footSlip(
      sampleCycle('run', a + ((b - a) * i) / steps),
      sampleCycle('run', a + ((b - a) * (i + 1)) / steps),
      'l',
    );
    x += dx;
    z += dz;
  }
  near(z, -info.stride * (b - a), 0.01, 'the planted foot goes back under him as fast as he runs');
  near(x, 0, 0.01, 'and not sideways');
  // the same pose moved bodily: the slip is the move
  const pose = sampleCycle('run', a),
    [dx, dz] = footSlip(pose, { ...pose, moveX: pose.moveX + 0.1, moveZ: pose.moveZ - 0.25 }, 'l');
  near(dx, 0.1, 1e-9, 'dragged sideways');
  near(dz, -0.25, 1e-9, 'dragged back');
  assert.deepEqual(footSlip(pose, pose, 'r'), [0, 0]);
});

test('a joint’s turn reads as three angles and back, at the pole too', () => {
  const same = (p, q, what) => {
    const sign = p[3] * q[3] + p[0] * q[0] + p[1] * q[1] + p[2] * q[2] < 0 ? -1 : 1;
    p.forEach((v, i) => near(v, sign * q[i], 1e-9, `${what} [${i}]`));
  };
  for (const [a, b, c] of [
    [0, 0, 0],
    [0.4, -0.3, 0.9],
    [-2.8, 1.2, -2.5],
    [3.0, -1.5, 0.2],
    [1.1, Math.PI / 2, 0.6], // straight out sideways: the swing and the twist are one turn there
    [-0.7, -Math.PI / 2, 2.2],
  ]) {
    const q = ballQuaternion(a, b, c),
      angles = ballAngles(...q);
    near(Math.hypot(...q), 1, 1e-12, 'a unit quaternion');
    assert.ok(Math.abs(angles[1]) <= Math.PI / 2 + 1e-12, 'the opening stays within a right angle');
    same(ballQuaternion(...angles), q, `angles ${[a, b, c]}`);
  }
  // an arm lifted sideways past level: the same turn, written with the swing gone half round
  const [swing, out] = ballAngles(...ballQuaternion(0, 2.4, 0));
  near(Math.abs(swing), Math.PI, 1e-9, 'swing');
  near(out, Math.PI - 2.4, 1e-9, 'out');
});

test('mixPoses carries a limb the short way between two poses, straight through where its angles jump', () => {
  // the left arm lifted sideways to just under level, and to just over: its swing and twist are half a turn apart
  const arm = out => {
    const [a, b, c] = ballAngles(...ballQuaternion(0, out, 0));
    return { swing: -a, out: b, elbow: 0.3, twist: c };
  };
  const under = { ...P.rest(), lArm: arm(1.5) },
    over = { ...P.rest(), lArm: arm(1.65) },
    hand = pose => jointsOf(pose).lHand,
    a = hand(under),
    b = hand(over),
    mid = hand(mixPoses(under, over, 0.5));
  assert.ok(Math.abs(under.lArm.swing - over.lArm.swing) > 3, 'the angles are far apart');
  mid.forEach((v, i) => near(v, (a[i] + b[i]) / 2, 0.01, `the hand is half way [${i}]`));
});

test('placeRig stands the root where the clip has taken him and poses the joints about it', () => {
  const rig = buildAthlete(soccerLook(teamPalettes('Juanita').kangs)),
    anchor = { x: 12, z: -5, facing: 1.1 },
    world = node => {
      node.updateWorldMatrix(true, false);
      return node.matrixWorld.elements.slice(12, 15);
    };
  for (const name of ['runStart', 'fallBack', 'kick', 'run']) {
    const info = clipInfo(name);
    for (let i = 0; i < STEPS; i += 9) {
      const pose = moment(name, i),
        at = rootOf(pose, anchor),
        want = jointsOf(pose, { shoulderX: rig.joints.lArm.shoulder.position.x }),
        c = Math.cos(anchor.facing),
        s = Math.sin(anchor.facing);
      placeRig(rig, pose, anchor);
      near(rig.root.position.x, at.x, 1e-12, `${name} root x`);
      near(rig.root.position.z, at.z, 1e-12, `${name} root z`);
      near(rig.root.rotation.y, anchor.facing + pose.turn, 1e-12, `${name} root facing`);
      // the body stays over the root: the model's bounds are about it
      assert.ok(
        Math.hypot(rig.joints.body.position.x, rig.joints.body.position.z) < 1e-12,
        `${name}: the body is over the root`,
      );
      // and every joint is where the plain sums put it, seen from the anchor
      for (const [joint, node] of [
        ['hips', rig.joints.body],
        ['lAnkle', rig.joints.lLeg.ankle],
        ['rElbow', rig.joints.rArm.elbow],
      ]) {
        const [x, y, z] = want[joint],
          got = world(node);
        near(got[0], anchor.x + c * x + s * z, 1e-9, `${name} ${joint} x`);
        near(got[1], y, 1e-9, `${name} ${joint} y`);
        near(got[2], anchor.z - s * x + c * z, 1e-9, `${name} ${joint} z`);
      }
    }
    if (!info.loop) {
      const end = rootOf(sampleClip(name, info.duration));
      near(end.x, info.travel.x, 0.002, `${name} ends where its travel says`);
      near(end.z, info.travel.z, 0.002, `${name} ends where its travel says`);
    }
  }
  // a drawn pose goes nowhere: the root is the anchor, and the joints are setPose's
  const plain = buildAthlete(soccerLook(teamPalettes('Juanita').kangs));
  plain.setPose(P.ready(1, 0));
  placeRig(rig, P.ready(1, 0), anchor);
  assert.deepEqual(rootOf(P.ready(1, 0), anchor), anchor);
  near(rig.joints.body.position.y, plain.joints.body.position.y, 1e-12, 'a drawn pose’s height');
  near(rig.root.position.x, anchor.x, 1e-12, 'a drawn pose’s root');
});

test('carry is the run with a ball tucked under the right arm, and tucked() tucks any pose', () => {
  const carry = clipInfo('carry'),
    run = clipInfo('run');
  assert.ok(clipNames().includes('carry'));
  assert.equal(carry.name, 'carry');
  assert.equal(carry.stride, run.stride);
  assert.equal(carry.loop, true);
  assert.notEqual(carry.about, run.about);
  for (let i = 0; i < STEPS; i += 4) {
    const phase = i / STEPS,
      a = sampleCycle('carry', phase),
      b = sampleCycle('run', phase),
      joints = jointsOf(a),
      hand = joints.rHand,
      chest = joints.belly;
    assert.deepEqual(a.lArm, b.lArm, 'the other arm runs on');
    assert.deepEqual(a.lLeg, b.lLeg, 'and so do the legs');
    assert.equal(a.height, b.height);
    // the hand is held in front of the ribs, on its own side, whatever the stride is doing
    assert.ok(
      Math.hypot(hand[0] - chest[0], hand[1] - chest[1], hand[2] - chest[2]) < 0.34,
      `the hand is at the ribs at ${phase}`,
    );
    within(a.rArm.elbow, [1.6, 2.0], 'the tucked elbow');
    assert.deepEqual(
      sampleCycle('carry', phase, { mirror: true }).lArm,
      sampleCycle('carry', phase + 0.5).rArm,
    );
  }
  const drawn = P.run(1.3, 1),
    held = tucked(drawn, 'l');
  within(held.lArm.elbow, [1.6, 2.0], 'a drawn run, tucked on the left');
  assert.deepEqual(held.rArm, drawn.rArm);
  assert.equal(drawn.lArm.twist, undefined, 'the pose given is not changed');
  const loose = tucked(drawn, 'r', 0).rArm;
  for (const [key, value] of Object.entries(wholePose(drawn).rArm))
    near(loose[key], value, 1e-9, `no hold: ${key}`);
});
