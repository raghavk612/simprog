// The shooting drill's jump shot (and the free throw's set shot) as a pure function of time: no Three.js, no DOM, so it
// can be tested. drills3d.js poseShot puts it on a drill rig (the simple figure or the 3D athlete): the body's pose, the
// ball, and each wrist placed on the ball by arm IK, so the ball cannot drift out of the shooting hand.
//
// A one-motion jump shot, right-handed (a left-hander mirrors it):
//   gather  (holding Space)  knees and hips flex, the ball comes from the waist into the shooting pocket on the right of
//                            the chest, the right hand behind and under it, the left hand on its side
//   rise    (let go, u = 0)  the legs extend and he leaves the floor; the ball travels up the body just right of the
//                            midline with the right elbow under it, through the set point (above and in front of the
//                            forehead, wrist cocked back, elbow about 90 degrees, the guide hand on the side, elbow out)
//   release (u = RISE)       at the top of the jump the shooting arm extends and the wrist snaps; the guide hand stays
//                            where it was and comes off the ball (it does not push)
//   follow                   held: the shooting arm long at the rim with the wrist flexed down (the "goose neck"), the
//                            guide hand still up, until he lands on the same spot with soft knees; then he relaxes
// The free throw is a set shot: the same arms, a smaller dip and no jump (the heels come up).
//
// The frame is the shooter's own, from the midpoint of his shoulders: +x his left, +y up, +z the way he faces, in feet for
// an arm of REACH (the drill's athlete); poseShot scales it to the rig's arm.

export const RISE = 0.42, // seconds from letting go to the release (drillscenes.js launches the ball then)
  REACH = 2.0, // shoulder to wrist, feet, of the athlete the shot is written for
  PALM = 0.62, // ball centre to the wrist with the hand on the ball (ball radius 0.39 plus the hand)
  SHOULDER_X = 0.715, // half the shoulder width (the athlete's), feet
  TAKEOFF = 0.24, // lift the ball with the legs before leaving the floor
  G = 32.2;
export const JUMP = (G * (RISE - TAKEOFF) ** 2) / 2, // he releases at the top of the jump: about 6 inches
  LAND = RISE + (RISE - TAKEOFF);

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  sm = k => ((k = clamp(k)), k * k * (3 - 2 * k)),
  mix = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * k) : a + (b - a) * k),
  add = (a, b, s = 1) => a.map((v, i) => v + b[i] * s),
  unit = v => {
    const l = Math.hypot(...v) || 1;
    return v.map(x => x / l);
  },
  // Keep a complete hand plane: the palm normal faces the ball and the fingers run along its surface. A wrist
  // position alone cannot tell the rig which side of the hand should touch the ball.
  tangent = (normal, hint) => unit(add(hint, normal, -normal.reduce((s, v, i) => s + v * hint[i], 0))),
  turn = (v, a) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
/* A value along keyframes [[time, value], ...], eased between keys and held outside them. */
export function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++)
    if (t <= keys[i][0]) {
      const [t0, a] = keys[i - 1],
        [t1, b] = keys[i];
      return mix(a, b, sm((t - t0) / Math.max(1e-6, t1 - t0)));
    }
  return keys[keys.length - 1][1];
}
/* A point along a Catmull-Rom curve through pts at s (0..1, spread evenly over the segments): one smooth path, no stop
   at the points it passes through. */
function curve(pts, s) {
  const n = pts.length - 1,
    f = clamp(s) * n,
    i = Math.min(n - 1, Math.floor(f)),
    k = f - i,
    p0 = pts[Math.max(0, i - 1)],
    p1 = pts[i],
    p2 = pts[i + 1],
    // Continue through the release with a faster outgoing tangent. Duplicating the endpoint makes the lift brake
    // just as the fingers should be sending the ball up and toward the rim.
    p3 = i + 2 <= n ? pts[i + 2] : p2.map((v, j) => 3 * v - 2 * p1[j]),
    k2 = k * k,
    k3 = k2 * k;
  return p1.map(
    (_, j) =>
      0.5 *
      (2 * p1[j] +
        (-p0[j] + p2[j]) * k +
        (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * k2 +
        (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * k3),
  );
}

/* ---- The shot's places (right-handed) ---- */
export const BALL = {
  ready: [-0.2, -1.5, 0.85], // held at the waist, in front
  pocket: [-0.42, -0.98, 0.84], // on the shooting side; the elbow stays under this same vertical path
  chest: [-0.42, -0.2, 0.94],
  set: [-0.42, 1.35, 0.94], // above the shooting eye, with the forearm under the ball
  release: [-0.42, 2.18, 1.1], // reach up through the release, with the elbow almost straight
};
// ball centre to the wrist (unit directions): the shooting hand behind and under the ball, the guide hand on its side
const NORMAL = {
  shoot: {
    ready: [-0.75, -0.25, -0.6],
    pocket: [-0.4, -0.55, -0.72],
    set: [-0.12, -0.55, -0.83],
    release: [-0.04, -0.62, -0.78],
  },
  guide: {
    ready: [0.92, -0.2, -0.3],
    pocket: [0.95, -0.05, -0.3],
    set: [0.97, -0.08, -0.2],
    release: [0.96, -0.2, -0.1],
  },
};
// where the elbows point: the shooting elbow under the ball toward the rim, the guide elbow out to the side
const POLE = {
  shoot: { low: [-0.5, -0.3, -0.6], high: [-0.12, -0.55, 1] },
  guide: { low: [0.6, -0.3, -0.5], high: [1, -0.25, 0.25], after: [0.35, -1, 0.15] },
};
// the follow-through's wrist: the forearm turned so the palm faces the rim, then bent (radians)
export const FOLLOW_PRON = 1.25,
  FOLLOW_FLEX = 1.1;
// the wrists off the ball (from the shoulders' midpoint): the follow-through and the arms let down
const WRIST = {
  follow: [-0.56, 1.63, 1.1], // continue along the shooting shoulder instead of sweeping sideways after release
  followLand: [-0.56, 1.53, 1.16], // keep the arm long while the landing softens
  guideOff: 0.14, // the guide hand comes off the ball this far to his left...
  guideHold: [0.95, 1.1, 0.65], // stay open beside the head without throwing the arm out to the side
  guideLand: [1.02, 0.93, 0.6],
  rest: [-0.78, -1.86, 0.25], // arms hanging, no ball (after the shot until the next one)
};
// the body: ready stance, gathered (the dip), in the air, landed
const BODY = {
  ready: { lean: 0.07, hip: [-0.3, -0.3], knee: [0.6, 0.6] },
  dip: { lean: 0.15, hip: [-0.56, -0.54], knee: [1.08, 1.04] },
  air: { lean: 0.02, hip: [-0.06, -0.14], knee: [0.12, 0.3] },
  apex: { lean: 0.01, hip: [-0.025, -0.08], knee: [0.08, 0.18] },
  touch: { lean: 0.065, hip: [-0.17, -0.2], knee: [0.36, 0.42] },
  land: { lean: 0.12, hip: [-0.55, -0.5], knee: [1.05, 0.98] },
  upright: { lean: 0.02, hip: [-0.02, -0.04], knee: [0.04, 0.06] }, // a set shot's release: legs straight, on his toes
};

/* The shot at time u (seconds from letting go; negative while he gathers, when `crouch` (0..1) says how far into the dip
   he is, 0 being his ready stance), for a jump shot or a set shot (free throw), with either hand. Returns
   { body: {y, lean, head, hip, knee} (the drill pose fields; hip/knee [right, left]), held, ball (shoulder frame, or null
   once it is away), R, L: {p: the wrist (shoulder frame), pole, palm (normal), fingers (tangent), flex (+ toward the palm), pron, grip (finger curl), on (the hand is on the
   ball), pv (1: placed from the pivot, keeping its distance to it; 0: from his shoulders)}, pivot (the point a smaller
   arm's frame is scaled about: the ball while held), clear (0..1: the room round his head the ball takes as it passes) }. c0: how far into the dip he was when he let go (so the rise starts from there). */
export function shotFrame(u, { crouch = 0, c0 = 1, set = false, hand = 'R', figure = false } = {}) {
  const f = rightShot(u, crouch, c0, set, figure ? PLACES.figure : PLACES.athlete);
  return hand === 'L' ? mirror(f) : f;
}
function rightShot(u, crouch, c0, set, Q) {
  const dipK = set ? 0.7 : 1; // a free throw dips less
  const bodyAt = c => {
    const d = mixBody(BODY.ready, BODY.dip, c * dipK);
    return d;
  };
  const gather = sm(clamp(u < 0 ? crouch : c0) * 1.25),
    pocket = mix(BALL.ready, BALL.pocket, gather),
    gripS = mix(NORMAL.shoot.ready, NORMAL.shoot.pocket, gather),
    gripG = mix(NORMAL.guide.ready, NORMAL.guide.pocket, gather);
  let body,
    y = 0,
    ball = null,
    held = true,
    nS,
    nG,
    k = 0; // 0 in the pocket, 1 at the release: how far up the ball is (hands roll into the shooting grip)
  if (u < 0) {
    body = bodyAt(crouch);
    k = 0;
    ball = pocket;
    nS = unit(gripS);
    nG = unit(gripG);
  } else {
    // the legs: from the dip he let go at, extend, leave the floor, the air, land soft, stand back up
    const start = bodyAt(c0);
    if (set) {
      body =
        u < RISE
          ? mixBody(start, BODY.upright, sm(u / RISE))
          : mixBody(BODY.upright, BODY.ready, sm((u - RISE - 0.35) / 0.5));
      y = u < RISE ? 0.08 * sm(u / RISE) : 0.08 * (1 - sm((u - RISE - 0.2) / 0.3)); // up on his toes
    } else {
      if (u < TAKEOFF) body = mixBody(start, BODY.air, sm(u / TAKEOFF));
      else if (u < RISE) body = mixBody(BODY.air, BODY.apex, sm((u - TAKEOFF) / (RISE - TAKEOFF)));
      else if (u < LAND) body = mixBody(BODY.apex, BODY.touch, sm((u - RISE) / (LAND - RISE)));
      else if (u < LAND + 0.1) body = mixBody(BODY.touch, BODY.land, sm((u - LAND) / 0.1));
      else body = mixBody(BODY.land, BODY.ready, sm((u - LAND - 0.1) / 0.48));
      const a = u - TAKEOFF;
      // The same takeoff, apex and touchdown, with a brief push through the toes and soft contact at either end.
      // Easing only those edges avoids snapping the root from a planted foot to its full airborne velocity.
      y =
        u > TAKEOFF && u < LAND
          ? Math.max(0, (RISE - TAKEOFF) * G * a - (G * a * a) / 2) * sm(a / 0.025) * sm((LAND - u) / 0.035)
          : 0;
    }
    if (u < RISE) {
      // Start lifting with the legs, instead of keeping the ball at the waist until the last few frames. A short
      // charge starts at the actual gathered position, so letting go never teleports the ball into the full pocket.
      k = (u / RISE) ** 1.25;
      ball = curve([pocket, Q.chest, Q.set, Q.release], k);
      const w = sm((k - 0.35) / 0.5);
      nS = unit(mix(gripS, mix(NORMAL.shoot.set, NORMAL.shoot.release, sm((k - 0.7) / 0.3)), w));
      nG = unit(mix(gripG, mix(NORMAL.guide.set, NORMAL.guide.release, sm((k - 0.7) / 0.3)), w));
    } else held = false;
  }
  const head = -0.14 - body.lean * 0.8; // eyes on the rim
  // the wrists
  let R, L;
  const relS = add(Q.release, unit(NORMAL.shoot.release), PALM);
  if (held) {
    const hi = sm((k - 0.2) / 0.5);
    R = {
      p: add(ball, nS, PALM),
      pole: unit(mix(POLE.shoot.low, POLE.shoot.high, hi)),
      flex: -0.8 * sm((k - 0.3) / 0.4) + (u >= 0 ? sm((u - (RISE - 0.03)) / 0.03) * 0.4 : 0),
      pron: 0.5 * hi,
      grip: mix(0.45, 0.18, u >= 0 ? sm((u - (RISE - 0.025)) / 0.025) : 0),
      contact: 1,
      on: true,
      pv: 1,
    };
    // the guide hand comes off the ball as the shooting arm extends past the set point, and stays where it was
    const off = u >= 0 ? sm((k - Q.offK) / 0.1) : 0;
    L = {
      p: mix(add(ball, nG, PALM), Q.guideUp, off),
      pole: unit(mix(POLE.guide.low, POLE.guide.high, hi)),
      flex: 0.15 * hi,
      pron: 0,
      grip: mix(0.4, 0.15, off),
      contact: 1 - off,
      on: off < 0.5,
      pv: 1 - off,
    };
  } else {
    // after the release: the shooting arm up and through at the rim with the wrist snapped, the guide hand up at his
    // side, both held until he has landed; then they come down to his sides. Each elbow points the way its hand's
    // height says (forward under a high hand, back behind a low one), so the arms never twist on the way down.
    const v = u - RISE,
      landV = LAND - RISE,
      hold = landV + 0.32,
      down = sm((v - hold) / 0.68),
      r =
        v < 0.14
          ? mix(relS, Q.follow, sm(v / 0.14))
          : v < hold
            ? mix(Q.follow, Q.followLand, sm((v - 0.14) / (hold - 0.14)))
            : mix(Q.followLand, WRIST.rest, down),
      l =
        v < 0.18
          ? mix(Q.guideUp, Q.guideHold, sm(v / 0.18))
          : v < hold
            ? mix(Q.guideHold, Q.guideLand, sm((v - 0.18) / (hold - 0.18)))
            : mix(Q.guideLand, [-WRIST.rest[0], WRIST.rest[1], WRIST.rest[2]], down),
      high = p => sm((p[1] + 0.3) / 0.8);
    // the wrist snaps about the palm's own axis: the forearm turns the palm to face the rim (FOLLOW_PRON) as it goes
    // through, so the bend shows as fingers reaching over toward the rim, not as the hand curling in over his head
    const snap = sm(v / 0.08);
    R = {
      p: r,
      pole: unit(mix(POLE.shoot.low, POLE.shoot.high, high(r))),
      flex: mix(-0.4, FOLLOW_FLEX, snap) * (1 - down) + 0.1 * down,
      pron: mix(0.5, FOLLOW_PRON, snap) * (1 - down),
      grip: mix(mix(0.18, 0.08, snap), 0.25, down),
      contact: 1 - sm(v / 0.14),
      on: false,
      pv: 1,
    };
    L = {
      p: l,
      // the guide elbow down and out, the forearm up: the hand beside his head, fingers up, not across it
      pole: unit(mix(POLE.guide.high, mix(POLE.guide.low, POLE.guide.after, high(l)), sm(v / 0.1))),
      flex: 0.15 * (1 - snap), // soften into the straight guide wrist instead of flipping its joint at release
      pron: 0,
      grip: mix(mix(0.15, 0.12, snap), 0.25, down),
      contact: 0,
      on: false,
      pv: 0,
    };
  }
  // the point the frame is scaled about on a rig whose arm is not REACH (drills3d.js poseShot): the ball while it is held,
  // so the palm keeps its size, then the release point, moving to the shoulders as the arms come down
  const down = held ? 0 : sm((u - LAND - 0.25) / 0.55),
    pivot = held ? ball : mix(Q.release, [0, 0, 0], down);
  if (held) {
    R.palm = nS.map(v => -v);
    L.palm = nG.map(v => -v);
    R.fingers = tangent(R.palm, [0, 1, 0]);
    L.fingers = tangent(L.palm, [0, 1, 0]);
  } else {
    const v = u - RISE,
      relax = sm((v - (LAND - RISE + 0.32)) / 0.68),
      releasePalm = unit(NORMAL.shoot.release.map(x => -x)),
      roll = 2.55 * sm(v / 0.16),
      // Rotate the whole hand basis, rather than blending opposite finger directions through zero. It leaves the
      // ball with the same orientation and rolls over toward the rim before relaxing beside the hip.
      palm = turn(releasePalm, roll),
      fingers = turn(tangent(releasePalm, [0, 1, 0]), roll),
      guidePalm = unit(mix(unit(NORMAL.guide.release.map(x => -x)), [0, 0, 1], sm(v / 0.22)));
    R.palm = unit(mix(palm, [1, 0, 0], relax));
    R.fingers = tangent(R.palm, mix(fingers, [0, -1, 0], relax));
    L.palm = unit(mix(guidePalm, [-1, 0, 0], relax));
    L.fingers = tangent(L.palm, [0, Math.cos(Math.PI * relax), Math.sin(Math.PI * relax)]);
  }
  // clear: how much of a rig's room round its head (drills3d.js FIGURE_ROOM) the shot takes: all of it while the ball
  // passes his head on the way up, none in the pocket or at the release
  const clear = held && u >= 0 ? sm((k - 0.15) / 0.3) * (1 - sm((k - 0.78) / 0.22)) : 0;
  return { body: { ...body, y, head, setShot: set, hand: 'R' }, held, ball, R, L, k, pivot, clear };
}
// where the guide hand comes off the ball (how far up the ball is, 0..1) and where it then stays: on the ball's side there,
// a little out to his left
const GUIDE_OFF_K = 0.8;
const guideUp = (set, release, offK) =>
  add(
    add(
      curve([BALL.pocket, BALL.chest, set, release], offK + 0.05),
      unit(mix(NORMAL.guide.set, NORMAL.guide.release, sm((offK + 0.05 - 0.7) / 0.3))),
      PALM,
    ),
    [WRIST.guideOff, -0.04, -0.06],
  );
/* The places that depend on the body. The athlete's are BALL's and WRIST's. The simple figure (Low graphics) has a head a
   ball 0.6 ft round and arms too short to hold a ball above it with the elbow bent: seen from behind (the drill camera),
   the athlete's set point hides the ball and both hands behind that head. Its ball goes up its right side and over the
   right of its head, the shooting arm extending as it goes; its guide hand helps the ball up to the chin and then lets go
   to stay up beside its head (guideUp), where it can be seen; its follow-through reaches out over its right shoulder.
   (In the athlete's units: poseShot scales them by the figure's arm, 1.71 / REACH.) */
export const FIGURE_PLACES = {
  chest: [-0.62, 0.5, 1.2], // up its right side, well in front of its face
  set: [-0.88, 2.05, 0.58], // on the figure: 0.75 ft right of its middle, its head's top level, in front
  release: [-0.64, 2.28, 0.88],
  follow: [-1.0, 1.5, 1.35], // out over its right shoulder, clear of its head from behind
  followLand: [-1.0, 1.35, 1.4],
  offK: 0.28, // its short guide arm lets go of the ball at the chin...
  guideUp: [1.35, 1.0, 0.53], // ...and stays up beside its head
  guideHold: [1.3, 0.95, 0.6],
  guideLand: [1.32, 0.88, 0.6],
};
const PLACES = {
  athlete: {
    chest: BALL.chest,
    set: BALL.set,
    release: BALL.release,
    follow: WRIST.follow,
    followLand: WRIST.followLand,
    guideHold: WRIST.guideHold,
    guideLand: WRIST.guideLand,
    offK: GUIDE_OFF_K,
  },
  figure: FIGURE_PLACES,
};
for (const q of Object.values(PLACES)) q.guideUp ??= guideUp(q.set, q.release, q.offK);
function mixBody(a, b, k) {
  return { lean: mix(a.lean, b.lean, k), hip: mix(a.hip, b.hip, k), knee: mix(a.knee, b.knee, k) };
}
// a left-hander: the same shot through his own middle
function mirror(f) {
  const mx = p => (p ? [-p[0], p[1], p[2]] : p),
    hand = h => ({ ...h, p: mx(h.p), pole: mx(h.pole), palm: mx(h.palm), fingers: mx(h.fingers) });
  return {
    ...f,
    body: {
      ...f.body,
      hand: 'L',
      hip: [f.body.hip[1], f.body.hip[0]],
      knee: [f.body.knee[1], f.body.knee[0]],
    },
    ball: mx(f.ball),
    pivot: mx(f.pivot),
    clear: f.clear,
    R: hand(f.L),
    L: hand(f.R),
  };
}
/* The shoulders (shoulder frame) the reach is checked against: right first. */
export const shoulders = (halfWidth = SHOULDER_X) => [
  [-halfWidth, 0, 0],
  [halfWidth, 0, 0],
];

/* ---- The drill camera: over the shooting shoulder ----
   Behind the shooter and round to his shooting side, far enough back that he is in the picture from his feet to the ball
   at the release, and looking past him at the rim, so the hoop sits beside him rather than behind his head and the aim
   guide's arc is seen a little from the side (a curve, not a straight line of dots). The farther back it stands the
   narrower its lens and the bigger the hoop next to him, so it goes as far back as the gym allows; the lens is still wide
   enough for the backboard to keep a margin above it and for the guide to climb through the picture (all but its last
   few, faintest dots at a three-point spot). On the wings and in the
   corners, where the side wall is close behind him, it comes in closer (with a wider lens) or swings round toward the
   middle of the court. Behind the side bleachers it rises to see over them.
   Pure: spot {x, z} in feet (shotphysics.js); returns {pos, look, fov (vertical degrees on a 16:9 stage), angle, dist}. */
export const CAMERA = {
  dist: 30, // camera to the shooter at most, feet (free throw: ftDist)
  ftDist: 30,
  minDist: 17, // never closer (he must fit)
  side: 20, // degrees round to his shooting side from straight behind
  up: 7, // camera height
  overBleachers: { x: 27, up: 7.2 }, // beyond this |x| the side bleachers are between him and the camera
  lookAt: 0.45, // the camera looks at this fraction of the way to the rim...
  lookY: 5.45, // ...at this height
  fov: 23.5, // at `dist`; a nearer camera widens it so the frame stays the same
  room: { x: 44, zMin: -11, zMax: 56 }, // inside the gym's walls
  minAspect: 0.8, // the stage keeps this lens down to a 4:5 phone stage (drills3d.js createStage), so the hoop stays big
};
// below this angle from straight behind the guide's arc flattens into a line again
const MIN_ANGLE = 14;
export function shotCamera(spot, { ft = false, hand = 'R' } = {}) {
  const C = CAMERA,
    d = Math.hypot(spot.x, spot.z) || 1,
    fx = -spot.x / d,
    fz = -spot.z / d,
    far = ft ? C.ftDist : C.dist,
    dir = hand === 'L' ? -1 : 1;
  // a camera `dist` back at angle `a` (degrees from straight behind, + toward his right): behind him is -f, his right
  // is (-fz, fx)
  const at = (a, dist) => {
    const r = (a * Math.PI) / 180,
      bx = -fx * Math.cos(r) - fz * Math.sin(r),
      bz = -fz * Math.cos(r) + fx * Math.sin(r);
    return [spot.x + bx * dist, spot.z + bz * dist];
  };
  const inRoom = ([x, z]) => Math.abs(x) <= C.room.x && z >= C.room.zMin && z <= C.room.zMax;
  // the farthest it can stand at each angle, the shooting side's angle first; a swing costs 0.6 ft of distance a degree
  let best = null;
  for (const swing of [0, 6, -6, 12, -12, 18, -18, 24, -24, 30, -30, 40, -40, 50, -50]) {
    const a = (C.side + swing) * dir;
    let dist = far;
    while (dist > C.minDist && !inRoom(at(a, dist))) dist -= 0.5;
    if (!inRoom(at(a, dist))) continue;
    const score = dist - Math.abs(swing) * 0.6 - (Math.abs(a) < MIN_ANGLE ? 20 : 0);
    if (!best || score > best.score) best = { a, dist, score };
  }
  best ??= { a: C.side * dir, dist: C.minDist };
  const [x, z] = at(best.a, best.dist),
    up = Math.abs(x) > C.overBleachers.x ? C.overBleachers.up : C.up,
    fov = (2 * Math.atan((Math.tan((C.fov * Math.PI) / 360) * C.dist) / best.dist) * 180) / Math.PI;
  return {
    pos: [x, up, z],
    // (a raised camera looks a little further down, so his feet stay in the picture)
    look: [spot.x + fx * d * C.lookAt, C.lookY - (up - C.up) * 0.6, spot.z + fz * d * C.lookAt],
    fov,
    angle: best.a,
    dist: best.dist,
  };
}

/* ---- The aim guide's dots ----
   The guide (shotphysics.js guidePoints: the first part of the flight at the sweet-spot power) is drawn as a trajectory:
   small dots that get smaller and fainter along the flight, so it reads as a curve leaving his hand rather than a column of
   beads. Dot i of n: its radius (feet) and opacity. */
export const GUIDE = { dots: 24, r: 0.13, rEnd: 0.45, alpha: 0.95, alphaEnd: 0.18 };
export function guideDot(i, n = GUIDE.dots) {
  const k = n > 1 ? i / (n - 1) : 0;
  return {
    r: GUIDE.r * (1 - (1 - GUIDE.rEnd) * k),
    opacity: GUIDE.alpha + (GUIDE.alphaEnd - GUIDE.alpha) * k ** 1.3,
  };
}

/* ---- Where the spot chip goes ----
   The spot's name sits in a top corner of the stage. The aim guide climbs through the top of the picture, on a phone
   right through the top left corner: the chip goes to whichever top corner the guide's dots leave clear (the left one
   if both are), and fades when neither is. w, h: the chip's size; W: the stage's width; pts: the dots on the stage
   ({x, y} in px, y down); pad: the gap kept round each dot. Returns 'left', 'right' or 'fade'. */
export const CHIP = { inset: 12, top: 10, pad: 6 };
export function chipPlace(w, h, W, pts, pad = CHIP.pad) {
  const clear = x0 =>
    !pts.some(p => p.x > x0 - pad && p.x < x0 + w + pad && p.y > CHIP.top - pad && p.y < CHIP.top + h + pad);
  if (clear(CHIP.inset)) return 'left';
  if (clear(W - CHIP.inset - w)) return 'right';
  return 'fade';
}
