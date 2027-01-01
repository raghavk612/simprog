// The stiff arm, as a script for the motion core (../../../motion/compile.js). The reference is §1.4 of
// docs/sport-motion/references/football-moves.md; the tackler's fall is the core's `fallBack` (react.js), a chain,
// with its way back worked out here from the arm that drives him.
//
//   he sprints                the ball already in his right arm, away from the tackler, who comes at him from his
//                             left front on a pursuit angle
//   0.80  the load            his pads come down, his shoulders turn to the man, the left arm stops swinging and
//                             cocks; the tackler commits: hips down, chest in, arms coming to wrap
//   1.30  the punch           a short one, to a locked elbow: the heel of his open left hand on the top of the
//                             tackler's near shoulder pad, while he stands on his right foot
//   1.30 to 1.56  the press   the arm stays locked as he drives on and is pushed off his line to his right; the
//                             tackler's struck shoulder goes back first, his head whips, his hips are stopped and
//                             then driven back by the arm; he takes his catch-steps back and away, knees folding
//   1.56  the hand comes off  as the man drops out of reach; the arm goes back to its swing, his eyes are upfield
//   1.9 on                    the tackler's hands and seat reach the turf together, he rocks onto his shoulder
//                             blades, slides, and ends on his side, propped on an elbow, looking after the runner
//
// The script is in the trick's own frame: z the way he runs from where the hand lands, x to his left.
//
// A locked arm is a rod: while the hand is on the pad, the pad is an arm's length from the runner's shoulder, so
// how far the tackler is driven back at each moment of the press is not free. It is worked out (`pressed`): the
// scene is compiled, the pad's distance from the shoulder is measured at each moment of the press, and the fall's
// `travel` is moved by what is missing, a few times over, until the two agree.
import {
  REACTIONS,
  fkInto,
  newFrame,
  sampleScene,
  targetPointInto,
  newSurfacePoint,
} from '../../../motion/index.js';
import { moments, runThrough, wayThrough } from '../../../stage/reelShape.js';
import { compileTrick } from './compile.js';
import { ballInArm, endsBack, handOnPad, onFoot } from './rules.js';

/** The moments of the move, in seconds from the start of its scene. */
export const STIFFARM_AT = Object.freeze({ load: 0.8, blow: 1.26, hit: 1.3, off: 1.47, end: 3.1 });
const AT = STIFFARM_AT;
const PRESS_S = AT.off - AT.hit;
// his run: flat out, a tenth slower while he presses, and on; pushed off his line to his right by the press
const WAY = runThrough({
  speed: [
    [0, 6.2],
    [AT.hit, 6.2],
    [AT.hit + 0.18, 5.6],
    [AT.off + 0.1, 5.7],
    [2.2, 6.3],
    [AT.end, 6.5],
  ],
  across: [
    [0, 0],
    [AT.hit + 0.08, 0],
    [AT.hit + 0.9, -0.3],
    [AT.end, -0.42],
  ],
  from: -8.06,
  end: AT.end,
});
const heroPath = () => [
  { t: 0, ...WAY(0), gait: 'carry' },
  ...moments(0.1, AT.end, 0.1).map(t => ({ t, ...WAY(t) })),
];
// the tackler: across the field at him from his left front, chopping his steps as he commits and squaring up to
// him, to an arm's length of him. `meets` is where he is as the hand lands; he comes straight at it along `FROM`
// (a unit way), at `PACE` (m/s at moments), and from `SQUARES_AT` he faces `SQUARE`: up the field at the runner
const FROM = [-0.83, -0.56];
const PACE = [
  [0, 5.0],
  [0.45, 5.0],
  [AT.blow, 2.4],
];
const SQUARES_AT = 0.9;
const SQUARE = -2.5;
const paceAt = t => {
  if (t <= PACE[1][0]) return PACE[0][1];
  const k = (t - PACE[1][0]) / (PACE[2][0] - PACE[1][0]);
  return PACE[1][1] + (PACE[2][1] - PACE[1][1]) * k * k * (3 - 2 * k);
};
function tacklerPath(meets) {
  // (how far he still has to go at each moment: his pace summed back from the blow; the moments are evenly apart
  // to the blow itself: a last short one makes the curve through them ring. One more is written beyond the blow,
  // going on as he was: a path that ended at the blow would have him stopping into it, and the fall takes his
  // path from the blow on)
  const FINE = 0.004,
    n = Math.round(AT.blow / FINE),
    left = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) left[i] = left[i + 1] + paceAt((i + 0.5) * FINE) * FINE;
  const step = AT.blow / 12,
    times = moments(0, AT.blow + step, step),
    way = wayThrough(
      times.map(t => {
        const d = t > AT.blow ? -PACE[2][1] * (t - AT.blow) : left[Math.round(t / FINE)];
        return [t, meets[0] - FROM[0] * d, meets[1] - FROM[1] * d];
      }),
      [
        [FROM[0] * PACE[0][1], FROM[1] * PACE[0][1]],
        [FROM[0] * PACE[2][1], FROM[1] * PACE[2][1]],
      ],
    );
  return times.map(t => ({ t, ...way(t), ...(t >= SQUARES_AT - 1e-9 ? { face: SQUARE } : null) }));
}

/**
 * The stiff arm's shot (../../../stage/reel.js shotCamera): in front of him and a little to his ball side, so the
 * locked arm points across the picture to the tackler, who is seen from his front (the hand on his pad, his head
 * going back), and comes at the runner from the far side, never across the lens; it comes round in front of him
 * as he goes, and the man he has left on the turf stays in the picture behind him. He stands a little left of
 * where a shot usually has him (`lead`): the tackler is beside him in the picture, on its right.
 */
export const STIFFARM_SHOT = Object.freeze({
  az: [-32, -6],
  dist: [7.0, 6.4],
  y: [1.1, 1.3],
  aim: 1.1,
  lead: 0.01,
  v: 25,
  h: 30,
});

// The way he is driven: mostly the way the runner is going, and off to the runner's left (radians from +z to +x).
const DRIVEN = 0.35;
const LOCKED_M = 0.69; // shoulder to palm with the elbow locked, and a finger's breadth of air under the heel
const LANDS_AT = 0.6; // radians from the way he runs round to his left: where the arm points as the hand lands
// The arm is a rod from the moment the heel of the hand is down. It first stands his trunk up and throws his
// struck shoulder back (his hips are still coming: they are not driven until his head has gone), then drives his
// hips: the lean of his trunk is worked out at `LEANS` (seconds after the blow), his way back at `DRIVES`.
const LEAD_S = AT.hit - AT.blow; // the chain is begun this long before the hand is down: it takes that long to show
const LEANS = [0.04, 0.06, 0.08, 0.1, 0.12, 0.14];
const HELD = [0.06, 0]; // until the hand is down his hips have not been moved by it
const DRIVES = moments(0.08, LEAD_S + PRESS_S + 0.04, 0.02);
const MOST_PUSH = 44; // m/s²: the hardest the arm speeds his hips up
const KEEPS = 0.93; // of his pace, from one fiftieth of a second to the next
const MOST_STEP = 0.05; // metres a pass of the working-out moves a moment of his way back
const MOST_PACE = 5.2; // m/s: the fastest the arm drives him
const MOST_WHIP = 14; // radians a second: the fastest it stands his trunk up
const LEAN_ARM = 0.6; // metres the pad moves for a radian of his trunk's lean
const AIR_M = 0.012; // how far off the pad the solved rod keeps the heel of the hand, metres
const AFTER = [0.6, 2.6]; // the chain lets him go into his slide at this moment, at this speed (m/s)

// The fall: the core's own with his trunk's lean through the first tenth of a second as the arm has it (`leans`:
// [[seconds, radians], ...]), and his chin thrown a little further forward as his shoulders go (he has come in
// lower than the core's man, and his head must still be seen to lag his trunk).
const fallOf = (leans, travel) => ({
  ...REACTIONS.fallBack,
  travel,
  keys: [
    ...REACTIONS.fallBack.keys.map(key =>
      key.at === 0.08 ? { ...key, head: 0.34, lean: leans.find(([t]) => t === 0.08)[1] } : key,
    ),
    ...leans.filter(([t]) => t !== 0.08).map(([at, lean]) => ({ at, lean })),
  ].sort((a, b) => a.at - b.at),
});

function script(meets, leans, travel) {
  return {
    sport: 'football',
    duration: AT.end,
    actors: [
      {
        id: 'hero',
        team: 'kangs',
        number: 37,
        path: heroPath(),
        holds: [{ t: 0, grip: 'tuck', side: 'r' }],
        // his eyes are on the man's pads while he loads and punches, and back upfield as he presses
        look: [{ t: AT.load - 0.2, at: 'd1', until: AT.hit - 0.1 }],
      },
      {
        id: 'd1',
        team: 'opponent',
        number: 52,
        path: tacklerPath(meets),
        look: [{ t: 0, at: 'hero', until: AT.blow }],
        reacts: [
          { t: AT.blow, kind: 'commit' },
          { t: AT.blow, kind: 'fallBack.pressed', by: 'hero', dir: DRIVEN },
        ],
      },
    ],
    // (nobody plays the ball: it is in his arm from the first moment to the last)
    ball: { at: [3.4, 0, -12] },
    touches: [
      {
        id: 'arm',
        t: AT.hit,
        who: 'hero',
        kind: 'stiffArm.reel',
        side: 'l',
        on: 'd1',
        onSide: 'l',
        hold: PRESS_S,
      },
    ],
    marks: { beat: AT.hit, arm: 'arm' },
    rules: [
      // the heel of the hand on the pad as it lands and through the press, the elbow locked, never the mask
      handOnPad({ id: 'arm' }),
      // on his right foot as it lands: the arm and the opposite leg work together
      onFoot({ who: 'hero', side: 'r', t: AT.hit }),
      // the ball stays in the arm away from the tackler
      ballInArm({ who: 'hero', side: 'r' }),
      // the tackler ends a couple of metres back from where the hand found him, on the runner's left
      endsBack({ who: 'd1', of: 'hero', t: AT.blow }),
    ],
    own: { reactions: { 'fallBack.pressed': fallOf(leans, travel) } },
  };
}
// His way back as the fall's `travel`: the press's keys, then slowing into the slide.
function travelOf(press) {
  const last = press.at(-1),
    before = press.at(-2),
    pace = Math.max(AFTER[1], (last[1] - before[1]) / (last[0] - before[0])),
    keys = [[0, 0, 0], HELD, ...press],
    n = 4;
  // (from the pace the arm leaves him with down to the pace he slides off at, evenly)
  let [t, far] = last;
  for (let i = 1; i <= n; i++) {
    const to = last[0] + ((AFTER[0] - last[0]) * i) / n,
      v0 = pace + ((AFTER[1] - pace) * (i - 1)) / n,
      v1 = pace + ((AFTER[1] - pace) * i) / n;
    far += ((v0 + v1) / 2) * (to - t);
    t = to;
    keys.push(i === n ? [t, far, AFTER[1]] : [t, far]);
  }
  return keys;
}
const pad = newSurfacePoint();
// The pad from the shoulder at a moment of a compiled scene: the rod between them (x, y, z), how long it is, the
// way (flat) it points, how much of it is flat, and where his hips are.
function rodAt(perf, frame, t) {
  const hero = perf.byId.get('hero'),
    him = perf.byId.get('d1'),
    f = sampleScene(perf, t, 0, frame),
    a = f.actors[hero.index],
    b = f.actors[him.index],
    sh = fkInto(a.pose, hero.dims, a.fk).l.shoulder,
    sa = Math.sin(a.yaw),
    ca = Math.cos(a.yaw),
    sb = Math.sin(b.yaw),
    cb = Math.cos(b.yaw),
    p = targetPointInto(fkInto(b.pose, him.dims, b.fk), 'shoulderPad', 'l', pad).p,
    rod = [
      b.x + cb * p[0] + sb * p[2] - (a.x + ca * sh[0] + sa * sh[2]),
      p[1] - sh[1],
      b.z - sb * p[0] + cb * p[2] - (a.z - sa * sh[0] + ca * sh[2]),
    ],
    flat = Math.hypot(rod[0], rod[2]),
    far = Math.hypot(...rod);
  return { rod, far, way: [rod[0] / flat, rod[2] / flat], level: flat / far, at: [b.x, b.z] };
}
// The scene with his place at the blow, and his trunk's lean and his way back through the press, worked out from
// the arm.
function pressed() {
  const dir = [Math.sin(DRIVEN), Math.cos(DRIVEN)],
    want = LOCKED_M + AIR_M,
    first = REACTIONS.fallBack.keys[0].lean;
  let meets = [0.9, 0.6],
    leans = LEANS.map(t => [t, first - 7 * t]),
    press = DRIVES.map(t => [t, 3.2 * (t - HELD[0])]);
  const made = () => compileTrick(script(meets, leans, travelOf(press)));
  // as the hand lands the pad is an arm's length from his shoulder, out where the arm points
  for (let pass = 0; pass < 5; pass++) {
    const perf = made(),
      { rod } = rodAt(perf, newFrame(perf), AT.hit),
      flat = Math.sqrt(want ** 2 - rod[1] ** 2);
    meets = [meets[0] + Math.sin(LANDS_AT) * flat - rod[0], meets[1] + Math.cos(LANDS_AT) * flat - rod[2]];
  }
  for (let pass = 0; pass < 16; pass++) {
    const perf = made(),
      frame = newFrame(perf);
    // his trunk: the rod is long, it has gone back too fast (more lean keeps the pad on the hand); short, too slow
    leans = leans.map(([t, lean]) => {
      const now = rodAt(perf, frame, AT.blow + t),
        yaw = frame.actors[perf.byId.get('d1').index].yaw,
        along = -(now.way[0] * Math.sin(yaw) + now.way[1] * Math.cos(yaw));
      return [t, lean + ((now.far - want) / now.level / (LEAN_ARM * Math.max(0.4, along))) * 0.6];
    });
    // (it only ever goes back, and no faster than a trunk does)
    leans.forEach((key, i) => {
      const [t0, lean0] = i ? leans[i - 1] : [0, first];
      key[1] = Math.min(lean0, Math.max(key[1], lean0 - MOST_WHIP * (key[0] - t0)));
    });
    press = press.map(([t, far]) => {
      const now = rodAt(perf, frame, AT.blow + t),
        along = now.way[0] * dir[0] + now.way[1] * dir[1],
        // (the rod is short: he is driven further along it; long: less. Square to the rod his way back does
        // nothing to its length, and past that the runner is going away from him: further keeps him on the hand)
        lever = Math.abs(along) < 0.3 ? 0.3 * Math.sign(along || 1) : along,
        step = (-(now.far - want) / now.level / lever) * 0.5;
      return [t, far + Math.max(-MOST_STEP, Math.min(MOST_STEP, step))];
    });
    // (he is never driven faster than a man is; and once he is going he keeps most of his pace from one moment to
    // the next: the arm can push him, and cannot hold him back)
    press.forEach((key, i) => {
      const [t0, far0] = i ? press[i - 1] : HELD,
        [t1, far1] = i > 1 ? press[i - 2] : i ? HELD : [0, 0],
        dt = key[0] - t0,
        keeps = far0 + ((far0 - far1) / (t0 - t1)) * KEEPS * dt;
      key[1] = Math.max(
        keeps,
        Math.min(key[1], far0 + Math.min(MOST_PACE, (far0 - far1) / (t0 - t1) + MOST_PUSH * dt) * dt),
      );
    });
  }
  return script(meets, leans, travelOf(press));
}

/** The stiff arm's script. */
export const stiffarmScript = () => pressed();
