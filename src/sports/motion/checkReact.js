// A blow going through a body, measured. ./react.js writes a reaction as a chain (the struck part first, the head a
// moment later, the hips still on their own way and then driven off it, catch-steps, hands and seat down together, a
// rock, a slide, a settle); this reads that order and those sizes back off the compiled scene as it will be seen, on
// the pure skeleton: when each part of him starts to go, how far back his trunk gets while he is still on his feet,
// whether his hips ever come back up, when each part of him reaches the turf and which is first, how far he tips,
// whether he bounces, how far he slides and whether he comes to rest; and that nothing of him is ever under the turf
// nor, once he lies on it, over it. tests/sportMotionReact.test.js holds every reaction to the references' figures.
import { GRAVITY } from './ball.js';
import { lowsOf } from './body.js';
import { newFrame, sampleScene } from './compile.js';
import { plantedAt } from './gait.js';
import { BONE, CAPSULES, fkInto, lowestOfPart } from './rig.js';

const ON_TURF = 0.02, // metres over the turf a part still counts as on it
  GONE = 0.15, // radians along the push: a part tipped this far from where the blow found it has begun to go
  MOVED = 0.03, // metres along the push: his hips have begun to be driven
  PUSH_READ_S = 0.4, // the way he is driven is read off where he is this long after the blow
  LANDED_S = 0.15, // this long after the chain has him down he has come to rest on the turf
  BOUNCE_S = 0.35; // a bounce is within this long of his hips reaching the turf (the rock that follows is not one)
const FEET = new Set(['lFoot', 'rFoot']),
  HANDS = ['lHand', 'rHand', 'lFore', 'rFore'];
const up = [0, 0, 0];
// Whether a foot that is down is carrying him at moment `t`.
const carries = (stance, t) => !!stance && !(t >= stance.bears);
// A bone's own upright on the field (the root turns it about the upright only, which leaves its height alone).
const uprightInto = (fa, bone, out) => {
  const R = fa.fk.R[bone],
    s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  out[0] = c * R[1] + s * R[7];
  out[1] = R[4];
  out[2] = -s * R[1] + c * R[7];
  return out;
};
// How far a bone is tipped along a way on the ground (`d`: x, z, one long): 0 upright, positive leaning that way.
const tippedAlong = (fa, bone, d) => {
  uprightInto(fa, bone, up);
  return Math.atan2(up[0] * d[0] + up[2] * d[1], up[1]);
};

/**
 * What a blow does to `who`, read `hz` times a second from the moment it lands (his first reaction in the scene).
 * Seconds are from the blow; a thing that never happens is NaN. Returns null if nothing hits him.
 *   hit                      when the blow lands (scene seconds); `push`, the way it drives him ([x, z], one long)
 *   trunkGoes, headGoes      when his trunk, and his head, have tipped 0.15 rad along the push (the head lags)
 *   hipsGo                   when his hips have been driven 3 cm along it
 *   firstStep, steps         when his first catch-step lands, and how long each then lasts
 *   pitchOnFeet              the most his hips tip while a foot still carries him (radians)
 *   trunkBack                the furthest his trunk is off upright while only his feet are down (radians)
 *   rise                     the most his hips rise above where the blow found them (metres)
 *   climb                    the most they come back up once they have started down, before they reach the turf
 *   down { part: seconds }   when each part of him first reaches the turf (feet apart), and `first`, its name
 *   seat, hands              when his hips, and a hand or forearm, reach it
 *   headLow                  the lowest his head ever is (metres over the turf)
 *   tip                      the furthest his hips ever tip off upright (radians)
 *   rebound                  how far his hips bounce back up off the turf in the moments after they reach it
 *   slide                    how far he travels once he is down (metres), and `still`, his speed as the scene ends
 *   lowest                   the lowest his trunk, head and legs get (metres: negative is under the turf)
 *   armsUnder                how far under it the pose leaves an arm at the most (the stage lays it on the turf)
 *   hover                    once he has landed: the highest the lowest of his trunk, head and legs is (metres)
 *   resting, restingAtEnd    the fewest parts of him on the turf once he has landed, and how many as the scene ends
 *   seatAtEnd                how high the lowest of his hips is as the scene ends
 *   fall                     in the air with nothing down: the worst his hips' fall is off a thrown body's (a share
 *                            of g; NaN if he never leaves the ground)
 */
export function reactNumbers(perf, who, { hz = 240 } = {}) {
  const actor = perf.byId.get(who);
  if (!actor?.after) return null;
  const frame = newFrame(perf),
    fa = frame.actors[actor.index],
    hit = actor.after.t,
    dt = 1 / hz,
    // (the catch-steps that carry him: one that only stays on its spot under a man sitting down is not one)
    steps = (actor.after.steps ?? []).filter(step => !(step.bears <= step.t0)),
    // (the moment the chain has him down, if it does: ./react.js reactionLayer)
    landed =
      (actor.layers.find(layer => layer.react && Number.isFinite(layer.down))?.down ?? Infinity) + LANDED_S,
    out = {
      hit,
      push: [0, 0],
      trunkGoes: NaN,
      headGoes: NaN,
      hipsGo: NaN,
      firstStep: steps.length ? steps[0].t0 - hit : NaN,
      steps: steps.map(step => Math.min(step.t1, step.bears ?? Infinity) - step.t0),
      pitchOnFeet: 0,
      trunkBack: 0,
      rise: 0,
      climb: 0,
      down: {},
      first: '',
      seat: NaN,
      hands: NaN,
      headLow: Infinity,
      tip: 0,
      rebound: 0,
      slide: 0,
      still: 0,
      lowest: Infinity,
      armsUnder: 0,
      hover: 0,
      resting: Infinity,
      restingAtEnd: 0,
      seatAtEnd: NaN,
      fall: NaN,
    },
    read = t => {
      sampleScene(perf, t, 0, frame);
      return fkInto(fa.pose, actor.dims, fa.fk, true);
    };
  // the way he is driven: from where the blow finds him to where he is a moment on
  read(Math.min(perf.duration, hit + PUSH_READ_S));
  const then = [fa.x, fa.z];
  read(hit);
  const at0 = [fa.x, fa.z],
    far = Math.hypot(then[0] - at0[0], then[1] - at0[1]),
    // (a man hit where he stands and not driven anywhere: the way he was facing, backwards)
    d =
      far > 1e-3
        ? [(then[0] - at0[0]) / far, (then[1] - at0[1]) / far]
        : [-Math.sin(fa.yaw), -Math.cos(fa.yaw)],
    height0 = fa.pose.height,
    trunk0 = tippedAlong(fa, BONE.chest, d),
    head0 = tippedAlong(fa, BONE.head, d);
  out.push = d;
  let lowestYet = height0,
    seatAt = NaN, // where the hips' lowest point was as it first reached the turf
    downAt = null,
    heights = [],
    before = null;
  for (let i = 1, t = hit + dt; t <= perf.duration + 1e-9; i++, t = hit + i * dt) {
    const fk = read(t),
      since = t - hit,
      planted = carries(plantedAt(actor.plan, 'l', t), t) || carries(plantedAt(actor.plan, 'r', t), t);
    // when each part starts to go
    if (Number.isNaN(out.trunkGoes) && Math.abs(tippedAlong(fa, BONE.chest, d) - trunk0) > GONE)
      out.trunkGoes = since;
    if (Number.isNaN(out.headGoes) && Math.abs(tippedAlong(fa, BONE.head, d) - head0) > GONE)
      out.headGoes = since;
    if (Number.isNaN(out.hipsGo) && (fa.x - at0[0]) * d[0] + (fa.z - at0[1]) * d[1] > MOVED)
      out.hipsGo = since;
    // his hips, and his trunk, while his feet still carry him
    const tip = Math.acos(Math.max(-1, Math.min(1, fk.R[BONE.pelvis][4])));
    out.tip = Math.max(out.tip, tip);
    if (fa.mode === 'up' && planted) {
      out.pitchOnFeet = Math.max(out.pitchOnFeet, tip);
      uprightInto(fa, BONE.chest, up);
      out.trunkBack = Math.max(out.trunkBack, Math.acos(Math.max(-1, Math.min(1, up[1]))));
    }
    out.rise = Math.max(out.rise, fa.pose.height - height0);
    if (Number.isNaN(out.seat)) {
      lowestYet = Math.min(lowestYet, fa.pose.height);
      out.climb = Math.max(out.climb, fa.pose.height - lowestYet);
    }
    // the turf: what reaches it, and when
    // (his arms are laid on the turf where he is drawn: ./body.js. Here it is the rest of him)
    const lows = lowsOf(fk);
    out.lowest = Math.min(out.lowest, lows.body);
    out.armsUnder = Math.max(out.armsUnder, -lows.arms);
    let resting = 0;
    for (const part of CAPSULES) {
      const low = lowestOfPart(fk, part);
      if (low <= ON_TURF) resting++;
      if (FEET.has(part) || part in out.down || low > ON_TURF) continue;
      out.down[part] = since;
      if (!out.first) out.first = part;
    }
    out.restingAtEnd = resting;
    out.headLow = Math.min(out.headLow, lowestOfPart(fk, 'head'));
    const seat = lowestOfPart(fk, 'pelvis');
    out.seatAtEnd = seat;
    if (Number.isNaN(out.seat) && seat <= ON_TURF) {
      out.seat = since;
      seatAt = seat;
    } else if (since - out.seat <= BOUNCE_S) out.rebound = Math.max(out.rebound, seat - Math.max(seatAt, 0));
    if (Number.isNaN(out.hands) && HANDS.some(part => lowestOfPart(fk, part) <= ON_TURF)) out.hands = since;
    // lying down: on the turf, not over it
    if (fa.mode === 'down') {
      downAt ??= [fa.x, fa.z];
      out.slide = Math.max(out.slide, Math.hypot(fa.x - downAt[0], fa.z - downAt[1]));
      if (t >= landed) {
        out.hover = Math.max(out.hover, lows.body);
        out.resting = Math.min(out.resting, resting);
      }
    }
    // in the air with nothing on the turf: his hips fall as a thrown body's
    if (fa.mode === 'air' && lows.body > ON_TURF) heights.push(fa.pose.height);
    else {
      fallOf(heights, dt, out);
      heights = [];
    }
    out.still = before ? Math.hypot(fa.x - before[0], fa.z - before[1]) * hz : 0;
    before = [fa.x, fa.z];
  }
  fallOf(heights, dt, out);
  if (!Number.isFinite(out.resting)) out.resting = 0;
  return out;
}
// A run of heights in the air, `dt` apart: how far their fall is off a thrown body's, as a share of g.
function fallOf(heights, dt, out) {
  for (let i = 2; i < heights.length; i++) {
    const fall = (heights[i] - 2 * heights[i - 1] + heights[i - 2]) / (dt * dt),
      off = Math.abs(fall + GRAVITY) / GRAVITY;
    out.fall = Number.isNaN(out.fall) ? off : Math.max(out.fall, off);
  }
}

const cm = metres => `${(metres * 100).toFixed(1)} cm`,
  ms = seconds => `${Math.round(seconds * 1000)} ms`;
// What the references ask of a fall (docs/sport-motion/references: the locomotion reference's falls and contact
// reactions, the football reference's "being stiff-armed"), as limits.
const ASKED = Object.freeze({
  headLags: [0.045, 0.105], // seconds his head goes after his trunk (the reference's 0.05 to 0.10, as it is sampled)
  pitchOnFeet: 0.15, // radians his hips may tip while a foot still carries him
  trunkOnFeet: 1.05, // radians (60 degrees) his trunk may be off upright while only his feet are down
  rise: 0.03, // metres his hips may come up after a blow
  firstStep: { moving: [0.08, 0.15], set: [0.22, 0.38] }, // seconds to his first catch-step
  step: [0.095, 0.155], // seconds a catch-step lasts
  handsBeforeSeat: [-0.012, 0.08], // seconds his hands reach the turf before his seat
  tip: 1.66, // radians (95 degrees) his hips may tip
  rebound: 0.02, // metres his hips may bounce
  slides: 0.15, // metres a man knocked down at a run slides at the least
  still: 0.05, // m/s: at rest by the scene's end
  hover: 0.02, // metres the lowest of a lying body may be over the turf
  rests: 3, // parts of him on the turf, at the least, once he has landed
  lands: 0.012, // seconds one part may be late on the one it should follow (a sample or three)
});
const MOVING = 0.5; // how much of him was his gait's when the blow landed, from which he counts as on the move
/**
 * What is wrong with how each athlete who is hit goes down: the design's `react` row and `ground.hover`, read off
 * reactNumbers. `add(code, who, t, value, limit, text)` takes each problem (./check.js analyse). A fall is held to
 * what it is: every one to coming to rest on the turf, not over it and not head first; a fall with a side to it
 * (a man struck and driven back: `struck`) to the chain a blow travels through; and each to the order its own
 * parts reach the turf in (its `lands`).
 */
export function reactProblems(perf, add, { hz = 240 } = {}) {
  for (const actor of perf.actors) {
    const layer = actor.layers.find(one => one.react && one.def && !one.def.over);
    if (!layer || !actor.after) continue;
    const def = layer.def;
    // (a man who only gets up has not fallen here)
    if (def.upAt !== undefined || !Number.isFinite(layer.down)) continue;
    const n = reactNumbers(perf, actor.id, { hz }),
      who = actor.id,
      say = (code, value, limit, text) => add(code, who, n.hit, value, limit, text);
    if (def.struck) {
      const lag = n.headGoes - n.trunkGoes;
      if (!(lag >= ASKED.headLags[0] && lag <= ASKED.headLags[1]))
        say('react.order', lag, ASKED.headLags[0], `his head goes ${ms(lag)} after his trunk (50 to 100)`);
      if (!(n.hipsGo > n.headGoes))
        say(
          'react.hips',
          n.hipsGo,
          n.headGoes,
          `his hips are driven off (${ms(n.hipsGo)}) before his head has gone`,
        );
      if (n.pitchOnFeet > ASKED.pitchOnFeet)
        say(
          'react.pitch',
          n.pitchOnFeet,
          ASKED.pitchOnFeet,
          `his hips tip ${n.pitchOnFeet.toFixed(2)} rad while a foot still carries him`,
        );
      if (n.trunkBack > ASKED.trunkOnFeet)
        say(
          'react.trunk',
          n.trunkBack,
          ASKED.trunkOnFeet,
          `on his feet his trunk is ${((n.trunkBack * 180) / Math.PI).toFixed(0)}° off upright`,
        );
      const band = ASKED.firstStep[actor.after.moving > MOVING ? 'moving' : 'set'];
      if (!(n.firstStep >= band[0] && n.firstStep <= band[1]))
        say('react.steps', n.firstStep, band[0], `his first catch-step lands after ${ms(n.firstStep)}`);
      const off = n.steps.find(step => step < ASKED.step[0] || step > ASKED.step[1]);
      if (off !== undefined || n.steps.length < 2 || n.steps.length > 3)
        say(
          'react.step',
          off ?? n.steps.length,
          ASKED.step[0],
          `his catch-steps: ${n.steps.map(ms).join(', ')}`,
        );
      const early = n.seat - n.hands;
      if (!(early >= ASKED.handsBeforeSeat[0] && early <= ASKED.handsBeforeSeat[1]))
        say(
          'react.hands',
          early,
          ASKED.handsBeforeSeat[1],
          `his hands reach the turf ${ms(early)} before his seat`,
        );
      if (actor.after.moving > MOVING && n.slide < ASKED.slides)
        say('react.slide', n.slide, ASKED.slides, `he slides ${cm(n.slide)}`);
    }
    // (a man who gets up again in the scene comes up then: that is not the blow lifting him)
    if (!def.air && n.rise > ASKED.rise && !actor.layers.some(one => one.def?.upAt !== undefined))
      say('react.rise', n.rise, ASKED.rise, `his hips come up ${cm(n.rise)} after the blow`);
    if (n.first === 'head') say('react.head', 0, 0, 'his head is the first of him on the turf');
    if (n.tip > ASKED.tip)
      say('react.tip', n.tip, ASKED.tip, `his hips tip ${n.tip.toFixed(2)} rad: past flat`);
    if (n.rebound > ASKED.rebound)
      say('react.rebound', n.rebound, ASKED.rebound, `his hips bounce ${cm(n.rebound)}`);
    if (n.still >= ASKED.still)
      say(
        'react.rest',
        n.still,
        ASKED.still,
        `he is still moving at ${n.still.toFixed(2)} m/s as the scene ends`,
      );
    // the order his parts reach the turf in
    const lands = (def.lands ?? []).map(pattern => {
      const test = new RegExp(pattern);
      let at = Infinity;
      for (const [part, t] of Object.entries(n.down)) if (test.test(part)) at = Math.min(at, t);
      return { pattern, at };
    });
    for (let i = 1; i < lands.length; i++)
      if (!(lands[i - 1].at <= lands[i].at + ASKED.lands))
        say(
          'react.lands',
          lands[i - 1].at,
          lands[i].at,
          `his ${lands[i].pattern} reaches the turf before his ${lands[i - 1].pattern}`,
        );
    // lying: on the turf, on at least three parts of him
    if (n.hover > ASKED.hover)
      say('ground.hover', n.hover, ASKED.hover, `lying, the lowest of him is ${cm(n.hover)} over the turf`);
    else if (n.resting < ASKED.rests)
      say(
        'ground.hover',
        n.resting,
        ASKED.rests,
        `once he has landed only ${n.resting} parts of him are on the turf`,
      );
  }
}
