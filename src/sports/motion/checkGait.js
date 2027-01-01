// A stride, measured. ./cycles.js makes a runner's stride from the figures people run by; this reads those figures
// back off a compiled scene as it will be seen (his footsteps, his pins, every layer on him): how many steps a
// second and how long, how long a foot is down and how long neither is, how far the hips rise and fall and where in a
// stance they are lowest, the knee and the shin as the foot lands, how far the heel folds up and the knee drives,
// the trunk's lean, the shoulders against the hips, the head, the hands. tests/sportMotionGait.test.js holds each
// way of moving to the reference's ranges with it; ./check.js holds every athlete's steps to what legs can do.
import { newFrame, sampleScene } from './compile.js';
import { plantedAt } from './gait.js';
import { BONE, fkInto } from './rig.js';

const MOST_STEP_M = 2.5, // a step longer than this is a leap
  CADENCE = [2.4, 4.8], // steps a second a running man takes
  RUNNING_FROM = 2.6, // m/s: slower, he may be walking or setting his feet
  RETIMED_BEFORE_S = 1, // the steps of this long before a foot is planted for a touch are that touch's (./steps.js)
  RETIMED_AFTER_S = 0.7; // and those of this long after it: the leg that played the ball comes down as it can
const span = () => ({ low: Infinity, high: -Infinity });
const widen = (s, value) => {
  if (value < s.low) s.low = value;
  if (value > s.high) s.high = value;
};
const mean = list => (list.length ? list.reduce((sum, x) => sum + x, 0) / list.length : NaN);
// A bone's turn about the upright in his own frame: the way its forward axis points on the ground.
const yawOf = R => Math.atan2(R[2], R[8]);
// How far point `p` is along a bone's own sideways axis from the bone's origin `o`.
const sideOf = (R, o, p) => (p[0] - o[0]) * R[0] + (p[1] - o[1]) * R[3] + (p[2] - o[2]) * R[6];

/**
 * What `who` does between `from` and `to` of a compiled scene, read `hz` times a second. Angles are radians, the
 * rest metres and seconds:
 *   speed, steps, rate (steps a second), step (metres of his path a step), contact, flight (seconds a step);
 *   bob (the hips' highest less their lowest), lowAt (where in a stance they are lowest: 0 landing, 1 leaving),
 *   highInAir (his hips are highest at a moment neither foot is down);
 *   kneeTD, shinTD (the knee's bend and the shin's lean back from upright as a foot lands: an ankle ahead of its
 *   knee is positive), aheadTD (the ankle ahead of the hips then); kneeFold (the most a knee folds in the air),
 *   kneeDrive (the furthest forward a thigh comes); lean (the trunk off upright, forward positive: mean, and its
 *   least and most), shoulders and pelvis (how far each turns about the upright from the way he goes, each way),
 *   counter (the shoulders against the hips, each way), head (the most the head pitches off level), handAcross
 *   (the furthest a hand comes past the middle of his chest, in the chest's own frame: 0 or less is never),
 *   elbow { low, high }, armSwing { l, r } (how far each shoulder swings, each way).
 */
export function strideNumbers(perf, who, { from = 0, to = perf.duration, hz = 240 } = {}) {
  const actor = perf.byId.get(who);
  if (!actor) throw new Error(`nobody in the scene is ${who}`);
  const frame = newFrame(perf),
    fa = frame.actors[actor.index],
    read = t => {
      sampleScene(perf, t, 0, frame);
      return fkInto(fa.pose, actor.dims, fa.fk);
    },
    stances = ['l', 'r']
      .flatMap(side => actor.plan.feet[side].filter(s => !s.rest && s.t0 >= from && s.t1 <= to))
      .sort((a, b) => a.t0 - b.t0),
    height = span(),
    lean = span(),
    counter = span(),
    shoulders = span(),
    pelvis = span(),
    elbow = span(),
    swing = { l: span(), r: span() },
    leans = [],
    out = {
      speed: 0,
      steps: stances.length,
      rate: NaN,
      step: NaN,
      contact: mean(stances.map(s => s.t1 - s.t0)),
      flight: 0,
      bob: 0,
      lowAt: NaN,
      highInAir: false,
      kneeTD: NaN,
      shinTD: NaN,
      aheadTD: NaN,
      kneeFold: 0,
      kneeDrive: -Infinity,
      lean: { mean: NaN, low: 0, high: 0 },
      shoulders: 0,
      pelvis: 0,
      counter: 0,
      head: 0,
      handAcross: -Infinity,
      elbow,
      armSwing: { l: 0, r: 0 },
    };
  // as each foot lands
  const knees = [],
    shins = [],
    aheads = [],
    lows = [];
  for (const stance of stances) {
    const fk = read(stance.t0 + 1e-4),
      limb = fk[stance.side],
      leg = fa.pose[`${stance.side}Leg`];
    knees.push(leg.knee);
    shins.push(Math.atan2(limb.ankle[2] - limb.knee[2], limb.knee[1] - limb.ankle[1]));
    aheads.push(limb.ankle[2] - fk.hips[2]);
    // where in this stance the hips are lowest
    let lowest = Infinity,
      at = 0;
    for (let k = 0; k <= 24; k++) {
      const t = stance.t0 + ((stance.t1 - stance.t0) * k) / 24;
      sampleScene(perf, t, 0, frame);
      if (fa.pose.height < lowest) {
        lowest = fa.pose.height;
        at = k / 24;
      }
    }
    lows.push(at);
  }
  out.kneeTD = mean(knees);
  out.shinTD = mean(shins);
  out.aheadTD = mean(aheads);
  out.lowAt = mean(lows);
  // whole steps: from the first landing in the span to the last
  const first = stances.length > 1 ? stances[0].t0 : NaN,
    last = stances.length > 1 ? stances.at(-1).t0 : NaN;
  if (stances.length > 1) {
    sampleScene(perf, first, 0, frame);
    const far = fa.root.far;
    sampleScene(perf, last, 0, frame);
    out.rate = (stances.length - 1) / (last - first);
    out.step = (fa.root.far - far) / (stances.length - 1);
  }
  // and all the way through
  let moments = 0,
    inAir = 0,
    fast = 0;
  for (let i = Math.ceil(from * hz); i / hz <= to + 1e-9; i++) {
    const t = i / hz,
      fk = read(t),
      pose = fa.pose,
      chest = fk.R[BONE.chest],
      head = fk.R[BONE.head],
      forward = Math.atan2(chest[7], chest[4]); // the chest's own upright, tipped ahead
    moments++;
    fast += fa.root.speed;
    if (t >= first && t < last && !plantedAt(actor.plan, 'l', t) && !plantedAt(actor.plan, 'r', t)) inAir++;
    if (pose.height > height.high)
      out.highInAir = !plantedAt(actor.plan, 'l', t) && !plantedAt(actor.plan, 'r', t);
    widen(height, pose.height);
    widen(lean, forward);
    leans.push(forward);
    widen(shoulders, yawOf(chest));
    widen(pelvis, yawOf(fk.R[BONE.pelvis]));
    widen(counter, yawOf(chest) - yawOf(fk.R[BONE.pelvis]));
    out.head = Math.max(out.head, Math.abs(Math.asin(Math.max(-1, Math.min(1, head[5])))));
    // (a hand's place along the chest's own sideways axis, from the middle of the chest: his left is positive)
    out.handAcross = Math.max(
      out.handAcross,
      -sideOf(chest, fk.spine, fk.l.hand),
      sideOf(chest, fk.spine, fk.r.hand),
    );
    for (const side of ['l', 'r']) {
      const arm = pose[`${side}Arm`],
        leg = pose[`${side}Leg`];
      widen(elbow, arm.elbow);
      widen(swing[side], arm.swing);
      if (plantedAt(actor.plan, side, t)) continue;
      out.kneeFold = Math.max(out.kneeFold, leg.knee);
      out.kneeDrive = Math.max(out.kneeDrive, leg.hip);
    }
  }
  out.speed = fast / Math.max(1, moments);
  out.flight = stances.length > 1 ? inAir / hz / (stances.length - 1) : 0;
  out.bob = height.high - height.low;
  out.lean = { mean: mean(leans), low: lean.low, high: lean.high };
  out.shoulders = (shoulders.high - shoulders.low) / 2;
  out.pelvis = (pelvis.high - pelvis.low) / 2;
  out.counter = (counter.high - counter.low) / 2;
  out.armSwing = { l: (swing.l.high - swing.l.low) / 2, r: (swing.r.high - swing.r.low) / 2 };
  return out;
}

/**
 * What an athlete's planned footsteps ask of his legs that legs do not do, as problems: a step longer than a
 * leap, and a running man's feet turning over slower or faster than feet do. The beat is held on plain strides:
 * the steps into and out of a touch are stretched and shortened to put a foot beside the ball at its moment, as a
 * player's are, and are judged on the touch's own sheet. `add` is ./check.js's.
 */
export function stepProblems(perf, add) {
  const frame = newFrame(perf);
  for (const actor of perf.actors) {
    const fa = frame.actors[actor.index],
      landings = ['l', 'r']
        .flatMap(side => actor.plan.feet[side].filter(s => !s.rest && s.cycle))
        .sort((a, b) => a.t0 - b.t0);
    const planted = landings.filter(s => s.marked),
      retimed = t => planted.some(m => t > m.t0 - RETIMED_BEFORE_S && t < m.t1 + RETIMED_AFTER_S);
    for (let i = 1; i < landings.length; i++) {
      const a = landings[i - 1],
        b = landings[i],
        far = Math.hypot(b.x - a.x, b.z - a.z),
        took = b.t0 - a.t0;
      if (a.side === b.side || took <= 0) continue; // (a leg that was something else's for a step)
      // (a step he leaps from, ./steps.js `leap`, is as long as the leap)
      if (far > MOST_STEP_M && !a.leap)
        add(
          'root.step',
          actor.id,
          b.t0,
          far,
          MOST_STEP_M,
          `a step of ${far.toFixed(2)} m at ${b.t0.toFixed(2)}s`,
        );
      sampleScene(perf, b.t0, 0, frame);
      // (hit, falling or getting up, his feet are not a runner's; nor are they in the strides a touch re-times)
      if (fa.root.speed < RUNNING_FROM || fa.reacting > 0 || retimed(b.t0)) continue;
      const rate = 1 / took;
      if (rate < CADENCE[0] || rate > CADENCE[1])
        add(
          'root.cadence',
          actor.id,
          b.t0,
          rate,
          rate < CADENCE[0] ? CADENCE[0] : CADENCE[1],
          `his feet turn over ${rate.toFixed(1)} times a second at ${b.t0.toFixed(2)}s`,
        );
    }
  }
}
