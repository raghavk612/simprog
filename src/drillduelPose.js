// Presentation of the playable 1v1. Ground-space palms/feet make the ball, contact and support leg agree on the rigs.
// This module has no Three/DOM/state writes; the controller owns movement, shot odds and real defensive contact.
import { BALL_R, REL_H, LEAD } from './shotphysics.js';
import { shotFrame, RISE, BALL, FIGURE_PLACES } from './drillshot.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = x => ((x = clamp(x)), x * x * (3 - 2 * x));
const mix = (a, b, k) => a + (b - a) * k;
const blend = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const unit = a => {
  const n = Math.hypot(...a) || 1;
  return a.map(v => v / n);
};
const normalHand = side => ({
  p: [side * 0.48, -0.9, 0.6],
  pole: [side * 0.08, -0.6, -0.75],
  pv: 0,
  palmTarget: [side * 0.53, 3.8, 0.66],
  palm: [-side, 0, 0],
  fingers: [0, 0.6, 0.8],
  grip: 0.12,
  on: false,
  contact: 0,
});
const base = () => ({
  held: false,
  pivot: [0, 0, 0],
  clear: 0,
  body: { y: 0, lean: 0.13, hip: [-0.22, -0.22], knee: [0.58, 0.58], hand: 'R' },
  R: normalHand(-1),
  L: normalHand(1),
});

// A support foot moves back relative to the pelvis at the body's forward speed. Only the returning foot lifts.
export function duelFeet(stride, speed, velocity = [0, 1], width = 0.57, stagger = 0.08) {
  const moving = smooth(speed / 1.6),
    length = 0.78 * moving,
    n = Math.hypot(...velocity),
    direction = n > 0.001 ? velocity.map(v => v / n) : [0, 1];
  return [-1, 1].map((side, i) => {
    const phase = (((stride / (2 * Math.PI) + i * 0.5) % 1) + 1) % 1,
      support = phase < 0.58,
      swing = support ? 0 : (phase - 0.58) / 0.42,
      travel = support ? 1 - (2 * phase) / 0.58 : -1 + 2 * smooth(swing),
      lift = support ? 0 : Math.sin(Math.PI * swing) * 0.29 * moving;
    return {
      x: side * width + direction[0] * travel * length,
      y: lift,
      z: side * stagger + direction[1] * travel * length,
      roll: support ? 0 : -Math.sin(Math.PI * swing) * 0.18 * moving,
    };
  });
}

export function duelHandleFrame({
  time = 0,
  stride = 0,
  speed = 0,
  hand = -1,
  skill = null,
  velocity = [0, 1],
} = {}) {
  const f = base(),
    top = 2.88,
    floor = BALL_R + 0.015,
    phase = time * 1.65,
    bounce = Math.abs(Math.cos(Math.PI * phase)),
    side = -hand,
    baseline = [side * 0.92, floor + (top - floor) * bounce, 0.68];
  let ball = baseline,
    yaw = 0,
    activeSide = side,
    dip = 0,
    width = 0.68,
    stagger = 0.08,
    fake = 0,
    routing = 0;
  if (skill) {
    const u = clamp(skill.age / skill.duration),
      k = smooth(u),
      wave = Math.sin(Math.PI * u),
      from = -(skill.fromHand ?? hand),
      to = -(skill.toHand ?? hand),
      edge = smooth(skill.age / 0.085) * smooth((skill.duration - skill.age) / 0.085),
      downUp = Math.abs(Math.cos(Math.PI * u));
    let target = [...baseline];
    activeSide = u < 0.5 ? from : to;
    routing = edge;
    switch (skill.name) {
      case 'crossover':
        target = [mix(from * 0.92, to * 0.92, k), floor + (top - floor) * downUp, 0.68 + wave * 0.35];
        dip = wave * 0.18;
        break;
      case 'between':
        target = [mix(from * 0.92, to * 0.92, k), floor + (top - floor) * downUp, 0.68 - wave * 0.97];
        dip = wave * 0.23;
        width += wave * 0.14;
        stagger += wave * 0.34;
        break;
      case 'behind':
        target = [mix(from * 0.92, to * 0.92, k), floor + (top - floor) * downUp, 0.68 - wave * 1.52];
        yaw = -from * wave * 0.42;
        dip = wave * 0.11;
        break;
      case 'spin':
        target = [
          from * (0.92 + wave * 0.16),
          floor + (top - floor) * (0.7 + 0.3 * downUp),
          0.68 - wave * 0.72,
        ];
        yaw = (skill.side || 1) * Math.PI * 2 * k;
        dip = wave * 0.16;
        break;
      case 'stepback':
        target = [from * (0.92 - wave * 0.18), floor + (top - floor) * downUp, 0.68 + wave * 0.17];
        dip = wave * 0.24;
        stagger += wave * 0.19;
        break;
      case 'hesitation': {
        const pound = smooth((u - 0.48) / 0.52);
        target = [
          from * (0.92 + wave * 0.12),
          floor + (top - floor) * Math.abs(Math.cos(Math.PI * pound)),
          0.68 + wave * 0.2,
        ];
        dip = u < 0.48 ? -wave * 0.13 : wave * 0.2;
        break;
      }
      case 'pumpfake':
        fake = Math.sin(Math.PI * k) * edge;
        target = [from * 0.25, mix(top, 5.8, Math.sin(Math.PI * k)), 0.92];
        dip = -fake * 0.16;
        break;
    }
    // The start/end ease uses the same ongoing bounce as ordinary handling. Changing skills never teleports the ball.
    const baselineSide = u < 0.5 ? from : to;
    ball = blend([baselineSide * 0.92, baseline[1], baseline[2]], target, edge);
    if (skill.name === 'spin') yaw = (skill.side || 1) * Math.PI * 2 * k;
  }
  f.body.lean = 0.18 + Math.max(0, dip) * 0.3;
  f.body.knee = [0.78 + dip * 1.6, 0.78 + dip * 1.6];
  f.body.hip = f.body.knee.map(k => -k * 0.45);
  const swing = Math.sin(stride) * Math.min(0.3, speed / 25);
  f.body.hip[0] += swing;
  f.body.hip[1] -= swing;
  f.body.feet = duelFeet(stride, speed, velocity, width, stagger);
  const contactSide = activeSide < 0 ? 'R' : 'L',
    offSide = activeSide < 0 ? 'L' : 'R',
    palmY = Math.max(ball[1] + BALL_R, top + BALL_R - 0.2),
    handX = mix(activeSide * 0.92, ball[0], smooth((ball[1] - 2.2) / 0.65)),
    handle = f[contactSide];
  // The palm pushes the top of the ball, then stays near the hip during the ball's free bounce.
  handle.palmTarget = [handX, palmY, mix(0.68, ball[2], routing)];
  handle.palm = [0, -1, 0];
  handle.fingers = [0, 0, 1];
  handle.on = ball[1] >= top - 0.2;
  handle.grip = 0.08;
  f[offSide].palm = [-activeSide * 0.7, 0, 0.7];
  if (skill && skill.fromHand !== skill.toHand) {
    const transfer = smooth((skill.age / skill.duration - 0.26) / 0.48);
    for (const [key, s] of [
      ['R', -1],
      ['L', 1],
    ]) {
      const h = f[key],
        w = s === -skill.fromHand ? 1 - transfer : transfer;
      h.palmTarget = blend(
        [s * 0.53, 3.8, 0.66],
        [mix(s * 0.92, ball[0], smooth((ball[1] - 2.2) / 0.65)), palmY, mix(0.68, ball[2], routing)],
        w,
      );
      h.palm = unit(blend([-s * 0.7, 0, 0.7], [0, -1, 0], w));
      h.fingers = [0, 0.5 * (1 - w), 1];
    }
  }
  if (fake > 0.04) {
    // Both palms lift the ball into a convincing shooting fake; knees stay on the floor.
    for (const [key, s] of [
      ['R', -1],
      ['L', 1],
    ]) {
      const h = f[key],
        target = [ball[0] + s * BALL_R * 0.82, ball[1] - BALL_R * 0.57, ball[2]],
        normal = [-s * 0.82, 0.57, 0];
      h.palmTarget = blend(h.palmTarget || [s * 0.53, 3.85, 0.66], target, smooth(fake / 0.38));
      h.palm = unit(blend(h.palm, normal, smooth(fake / 0.38)));
      h.fingers = [0, 0, 1];
      h.pole = blend(h.pole, [s * 0.1, -1, 0.6], smooth(fake / 0.38));
      h.on = true;
      h.grip = 0.28;
    }
  }
  return { frame: f, ball, yaw, contactSide };
}

// The duel's collision solver releases at REL_H / LEAD. Bring the hands to that exact origin before release,
// rather than advancing the visible ball along the trajectory (which used to skip an immediate palm block).
export function duelShotFrame(age, options = {}) {
  const f = shotFrame(age, options),
    u = clamp(age / RISE),
    forward = smooth((u - 0.8) / 0.2);
  f.releaseTarget = [
    mix(-0.42, 0, forward),
    mix(5.7, REL_H, smooth((u - 0.55) / 0.45)),
    mix(0.95, LEAD, forward),
  ];
  f.releaseReference = f.ball || (options.figure ? FIGURE_PLACES.release : BALL.release);
  f.releaseWeight = age < RISE ? smooth((u - 0.55) / 0.2) : 1 - smooth((age - RISE - 0.18) / 0.4);
  return f;
}

export function duelDefenderFrame({
  reach,
  stride = 0,
  speed = 0,
  velocity = [0, 1],
  yaw = 0,
  ball,
  jump: motion,
} = {}) {
  const f = base(),
    phase = reach.phase,
    jump = phase === 'rise' || phase === 'fall',
    gather = phase === 'gather',
    recover = phase === 'recovery',
    bend = gather ? 1.02 : recover ? 0.85 : jump ? 0.2 : 0.75;
  f.body.y = reach.height;
  f.body.knee = [bend, bend];
  f.body.hip = [-bend * 0.45, -bend * 0.45];
  const swing = Math.sin(stride) * Math.min(0.2, speed / 30) * (jump ? 0 : 1);
  f.body.hip[0] += swing;
  f.body.hip[1] -= swing;
  f.body.lean = jump ? 0.06 : 0.18;
  f.body.feet = duelFeet(stride, jump || gather || recover ? 0 : speed, velocity, 0.68, 0);
  for (const [key, side] of [
    ['R', -1],
    ['L', 1],
  ]) {
    delete f[key].palmTarget;
    f[key].p = [side * 0.68, -0.65, 0.72];
    f[key].pole = [side * 0.12, -0.8, 0.2];
    f[key].palm = [0, 0, 1];
    f[key].fingers = [0, 1, 0];
  }
  if (jump || gather || recover) {
    const h = f.R,
      target = reach.hand,
      n = ball ? unit([ball.x - target.x, ball.y - target.y, ball.z - target.z]) : [0, 0, 1],
      cy = Math.cos(yaw),
      sy = Math.sin(yaw);
    h.palmWorld = [target.x, target.y, target.z];
    h.targetWeight = gather
      ? smooth((motion?.age || 0) / (motion?.windup || 0.1))
      : recover
        ? 1 - smooth(((motion?.age || 0) - (motion?.windup || 0.1) - (motion?.flight || 0.64)) / 0.22)
        : 1;
    h.palm = [n[0] * cy - n[2] * sy, n[1], n[0] * sy + n[2] * cy];
    h.fingers = Math.abs(h.palm[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
    h.pole = blend(h.pole, [-0.1, -0.3, 0.8], h.targetWeight);
    f.L.p = blend(f.L.p, [0.7, 0.75, 0.6], h.targetWeight);
  }
  return f;
}

export function duelDunkFrame(age, releaseAt = 0.53) {
  const f = base(),
    gather = smooth((age - 0.08) / 0.16),
    takeoff = 0.14,
    land = 1.02,
    air = clamp((age - takeoff) / (land - takeoff)),
    height = 3.9 * 4 * air * (1 - air),
    rise = smooth((age - 0.1) / (releaseAt - 0.1)),
    follow = smooth((age - releaseAt) / 0.22),
    landing = smooth((age - 0.85) / 0.17) * (1 - smooth((age - 1.02) / 0.25));
  f.body.y = height;
  f.body.knee = [mix(1.02, 0.2, gather) + landing * 0.75, mix(1.18, 0.42, gather) + landing * 0.55];
  f.body.hip = f.body.knee.map(k => -k * 0.45);
  f.body.lean = mix(0.18, -0.03, rise);
  const ball = [
      mix(-0.28, -0.45, rise),
      mix(3.45, 6.78, rise) + height - follow * 0.52,
      mix(0.87, 1.0, rise),
    ],
    turn = (smooth((rise - 0.6) / 0.4) * Math.PI) / 2;
  f.R.palm = [0, Math.cos(turn), Math.sin(turn)];
  f.R.palmTarget = ball.map((v, i) => v - f.R.palm[i] * BALL_R);
  f.R.fingers = [0, -Math.sin(turn), Math.cos(turn)];
  f.R.on = age <= releaseAt;
  f.R.pole = [-0.08, mix(-0.6, 0.1, rise), mix(-0.75, 0.65, rise)];
  f.L.palmTarget = [ball[0] + BALL_R, ball[1], ball[2]];
  f.L.p = [0.55, -0.45, 0.6];
  f.L.targetWeight = 1 - smooth((age - releaseAt * 0.4) / (releaseAt * 0.3));
  f.L.palm = [-1, 0, 0];
  f.L.fingers = [0, 1, 0];
  f.L.on = f.L.targetWeight > 0.9;
  return { frame: f, ball, approach: smooth(age / releaseAt), held: age <= releaseAt };
}
