import test from 'node:test';
import assert from 'node:assert/strict';
import {
  titleMatchup,
  titleCamera,
  JIB,
  JIB_FOV,
  flyIn,
  heroYaw,
  titleFov,
  SWEEP,
  STILL,
  HERO,
  END,
  titleMenu,
  titlePath,
  STANDS_Z,
  REEL,
  SHOTS,
  FEATURE,
  CYCLE,
  cutDue,
  reelShot,
  reelStep,
  reelCamera,
  heroFrame,
  warnNaN,
} from '../src/title.js';
import { guardSpot } from '../src/basketball.js';
import { MOVES, Routine } from '../src/moves/index.js';
import { courtContext } from '../src/moves/context.js';
import { seatLayout, fanBoxes, CAMERA_CLEAR } from '../src/seating.js';
import { cameraMethods } from '../src/arena/cameras.js';
import { STADIUM } from '../src/arena/stadium.js';

const games = [
  { opponent: 'Bothell', date: '12/1/2026' },
  { opponent: 'Skyline', date: '12/4/2026' },
  { opponent: 'Liberty', date: '12/8/2026' },
];
const data = {
  levels: {
    jv: { games },
    c: { games: [{ opponent: 'Redmond', date: '12/5/2026' }] },
    varsity: { games: [] },
  },
};
const save = (o = {}) => ({
  schedule: games,
  week: 1,
  wins: 1,
  losses: 0,
  finished: false,
  results: [{ opponent: 'Bothell' }],
  ...o,
});

test('a mid-season save shows the next opponent with the real record', () => {
  assert.deepEqual(titleMatchup(save(), data), {
    opponent: 'Skyline',
    game: 2,
    games: 3,
    wins: 1,
    losses: 0,
    date: '12/4/2026',
    continuing: true,
  });
});
test('a finished save shows the last result as the final game', () => {
  const m = titleMatchup(
    save({
      finished: true,
      week: 3,
      wins: 2,
      losses: 1,
      results: [{ opponent: 'Bothell' }, { opponent: 'Skyline' }, { opponent: 'Liberty' }],
    }),
    data,
  );
  assert.equal(m.opponent, 'Liberty');
  assert.equal(m.game, 3);
  assert.equal(m.games, 3);
  assert.equal(m.wins, 2);
  assert.equal(m.losses, 1);
  assert.equal(m.continuing, true);
});
test('no save uses the first real game of the chosen difficulty at 0-0', () => {
  assert.deepEqual(titleMatchup(null, data), {
    opponent: 'Bothell',
    game: 1,
    games: 3,
    wins: 0,
    losses: 0,
    date: '12/1/2026',
    continuing: false,
  });
  assert.equal(titleMatchup(undefined, data, 'rookie').opponent, 'Redmond');
  assert.equal(titleMatchup(null, data, 'elite').opponent, null);
});

test('the title establishing camera drifts above the near bowl and pivots left of the center-hung display', () => {
  assert.equal(SWEEP, 60);
  assert.equal(JIB.target[2], 0, 'the pivot is at center court with the suspended display');
  assert.ok(JIB.target[0] < -6.35, 'left of the board');
  let minAz = Infinity,
    maxAz = -Infinity;
  for (let t = 0; t <= SWEEP; t += 0.25) {
    const {
      position: [x, y, z],
      target: [tx, ty, tz],
    } = titleCamera(t);
    assert.ok(z > STADIUM.halfZ && z < STADIUM.halfZ + 7, `outside the cutaway upper bowl: z ${z} at ${t}`);
    assert.ok(Math.abs(x) < 18, `x ${x} at ${t}`);
    assert.ok(y >= 9.8 && y <= 10.2, `above lower fans but below the roof: y ${y} at ${t}`);
    assert.deepEqual([tx, ty, tz], JIB.target);
    const az = (Math.atan2(x - tx, z - tz) * 180) / Math.PI;
    minAz = Math.min(minAz, az);
    maxAz = Math.max(maxAz, az);
    assert.ok(Math.abs(Math.hypot(x - tx, z - tz) - JIB.dist) < 1e-9, 'horizontal distance');
  }
  assert.ok(
    minAz < -0.79 && maxAz > 0.79 && minAz >= -0.8001 && maxAz <= 0.8001,
    `azimuth ${minAz}..${maxAz}`,
  );
});
test('the title camera is periodic', () => {
  const a = titleCamera(0),
    b = titleCamera(SWEEP);
  a.position.forEach((v, i) => assert.ok(Math.abs(v - b.position[i]) < 1e-9));
  a.target.forEach((v, i) => assert.ok(Math.abs(v - b.target[i]) < 1e-9));
  const c = titleCamera(7),
    d = titleCamera(7 + SWEEP);
  c.position.forEach((v, i) => assert.ok(Math.abs(v - d.position[i]) < 1e-9));
});

test('the title lens is 46deg on wide screens, 65deg on tall ones, and eases to the broadcast 43deg during the fly-in', () => {
  assert.equal(JIB_FOV, 46);
  assert.equal(titleFov(16 / 10), 46);
  assert.equal(titleFov(16 / 9, 0), 46);
  assert.equal(titleFov(0.79), 65);
  assert.equal(titleFov(0.5, 0.6), 65);
  assert.equal(titleFov(1.6, 1), 43);
  assert.equal(titleFov(1.6, 7), 43);
  assert.equal(titleFov(1.6, -1), 46);
  assert.ok(Math.abs(titleFov(1.6, 0.5) - 44.5) < 1e-9, 'halfway');
  assert.ok(titleFov(1.6, 0.25) > 46 - 3 * 0.25, 'smoothstep, like the camera move');
  assert.ok(Math.abs(titleFov(1.6, 0.5, 38) - 40.5) < 1e-9, 'from a reel shot’s own lens');
});

// Pinhole projection of a world point for a camera at `position` looking at `target` (y up): normalised device coords, x and y in -1..1 when on screen.
const ndc = ({ position, target }, fov, aspect, [px, py, pz]) => {
  const sub = (a, b) => a.map((v, i) => v - b[i]),
    dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    unit = a => {
      const l = Math.hypot(...a);
      return a.map(v => v / l);
    };
  const f = unit(sub(target, position)),
    r = unit(cross(f, [0, 1, 0])),
    u = cross(r, f),
    d = sub([px, py, pz], position),
    k = Math.tan((fov * Math.PI) / 360),
    z = dot(d, f);
  return [dot(d, r) / (z * k * aspect), dot(d, u) / (z * k)];
};
// Actual center-jumbotron enclosure: all four faces, its metal rim, top marquee and underside (stadium.js).
const BOARD = {
  half: STADIUM.boardWidth / 2 + 0.34,
  top: STADIUM.boardY + STADIUM.boardHeight / 2 + 1.01,
  foot: STADIUM.boardY - STADIUM.boardHeight / 2 - 0.25,
};
for (const [w, h] of [
  [1280, 800],
  [1440, 900],
  [1920, 1080],
])
  test(`at ${w}x${h} the whole sweep holds the whole scoreboard right of 55% of the width, where the menu’s panel and its rule have ended, and the hero right of the menu with his feet in frame`, () => {
    const a = w / h,
      fov = titleFov(a);
    for (let t = 0; t <= SWEEP; t += 0.25) {
      const s = titleCamera(t),
        [hx] = ndc(s, fov, a, [HERO.x, 1.2, HERO.z]),
        [, fy] = ndc(s, fov, a, [HERO.x, 0, HERO.z]),
        corners = [-BOARD.half, BOARD.half].flatMap(x =>
          [BOARD.top, BOARD.foot].flatMap(y => [-BOARD.half, BOARD.half].map(z => ndc(s, fov, a, [x, y, z]))),
        ),
        xs = corners.map(c => c[0]),
        ys = corners.map(c => c[1]);
      // 55% of the width is 0.1 from the centre; the menu's column ends short of half the window
      assert.ok(Math.min(...xs) >= 0.1, `board right of 55% at ${t}: ${Math.min(...xs)}`);
      assert.ok(Math.max(...xs) < 0.96, `the whole board in the frame at ${t}: ${Math.max(...xs)}`);
      assert.ok(Math.max(...ys) < 0.85 && Math.min(...ys) > 0, `under the top edge at ${t}: ${ys}`);
      assert.ok(hx > 0.18 && hx < 0.32, `hero right of the menu, left of the lower third, at ${t}: ${hx}`);
      assert.ok(fy > -0.68, `feet above the utility bar (84% frame height) at ${t}: ${fy}`);
    }
  });
test('the reduced-motion still holds the hero clear of the menu and footer', () => {
  const a = 1440 / 900,
    fov = titleFov(a),
    [x] = ndc(titleCamera(STILL), fov, a, [HERO.x, 1.2, HERO.z]),
    [, foot] = ndc(titleCamera(STILL), fov, a, [HERO.x, 0, HERO.z]);
  assert.ok(STILL >= 0 && STILL < SWEEP);
  assert.ok(x > 0.18 && x < 0.32);
  assert.ok(foot > -0.68);
});

test('flyIn eases from the title shot to the broadcast end shot and clamps', () => {
  const from = titleCamera(12.5);
  assert.deepEqual(flyIn(0, from), from);
  assert.deepEqual(flyIn(1, from), END);
  assert.deepEqual(flyIn(-3, from), from);
  assert.deepEqual(flyIn(9, from), END);
  assert.deepEqual(END, { position: [0, 7.5, 15.5], target: [0, 1, 0] });
  const mid = flyIn(0.5, from);
  mid.position.forEach((v, i) => assert.ok(Math.abs(v - (from.position[i] + END.position[i]) / 2) < 1e-9));
  const q = flyIn(0.25, from);
  assert.ok(
    q.position[1] !== from.position[1] + (END.position[1] - from.position[1]) * 0.25,
    'smoothstep, not linear',
  );
});

test('the title hero plays to the near sideline, a little to the right of the jib, and never swivels', () => {
  const yaw = heroYaw(),
    fx = Math.sin(yaw),
    fz = Math.cos(yaw);
  assert.ok(
    Math.abs(yaw - -0.34682689338499356) < 1e-15,
    'the yaw his routine and the reel’s shots were set round',
  );
  assert.ok(Math.abs(yaw) < Math.PI / 2, 'faces the near (+z) sideline');
  for (let t = 0; t <= SWEEP; t += 0.25) {
    const [cx, , cz] = titleCamera(t).position,
      d = Math.hypot(cx - HERO.x, cz - HERO.z),
      cos = (fx * (cx - HERO.x) + fz * (cz - HERO.z)) / d;
    assert.ok(cos > Math.cos((25 * Math.PI) / 180), `within 25deg of the jib at ${t}`);
  }
  assert.equal(heroYaw(), yaw, 'a constant: he never swivels with the sweep');
});
test('the title menu has one purple button: Continue with a save, the start button once the form is open', () => {
  assert.deepEqual(titleMenu(false, true), { continue: null }, 'no save: no Continue at all');
  assert.deepEqual(titleMenu(false, false), { continue: null });
  assert.deepEqual(titleMenu(true, false), { continue: 'primary' });
  assert.deepEqual(
    titleMenu(true, true),
    { continue: 'secondary' },
    'New season opened the form: "Take over the Kangs" is the way forward',
  );
});

/* ---- The highlight reel (the camera's shots round the dribbler, cut on his moves) ---- */
const SPOTS = [0, 1, 2, 3, 4].map(k => ({ x: [-6, -2, 4, 8, 1][k], z: [-4, 4, -3, 3, 0][k] }));
// Where everyone but the hero stands in the idle gym (src/arena/idle.js): the Kangs on their spots (the hero's is his
// title spot), each visitor guarding his man, and the rebounder under the near-left hoop during the jumper.
const others = [
  ...SPOTS.filter((_, k) => k !== 2),
  ...SPOTS.map(s => guardSpot(s, 1, 1.7)),
  {
    x: courtContext({ x: HERO.x, z: HERO.z, yaw: heroYaw() }).feederWorld[0],
    z: courtContext({ x: HERO.x, z: HERO.z, yaw: heroYaw() }).feederWorld[2],
  },
];
const shotTimes = Array.from({ length: 29 }, (_, i) => (i * REEL.maxShot) / 28);

test('the reel never cuts during the walk-up, and holds a shot at least minShot against an ordinary move', () => {
  assert.equal(cutDue({ since: 30, changed: true, move: 'walkUp' }), false);
  assert.equal(cutDue({ since: 30, changed: false, move: null }), false);
  assert.equal(cutDue({ since: REEL.minShot - 0.01, changed: true, move: 'crossover' }), false);
  assert.equal(cutDue({ since: REEL.minShot, changed: true, move: 'crossover' }), true);
  assert.equal(
    cutDue({ since: REEL.minShot + 1, changed: false, move: 'crossover' }),
    false,
    'only on a move change',
  );
  assert.equal(
    cutDue({ since: REEL.minShot + 1, changed: true, move: 'dribble' }),
    false,
    'a plain dribble is no cue',
  );
});
test('a showpiece move may cut in sooner, and no shot outlasts maxShot', () => {
  assert.equal(cutDue({ since: REEL.showCut, changed: true, move: 'fingerSpin' }), true);
  assert.equal(cutDue({ since: REEL.showCut - 0.01, changed: true, move: 'fingerSpin' }), false);
  assert.equal(cutDue({ since: REEL.maxShot, changed: false, move: 'dribble' }), true);
  assert.ok(REEL.showCut < REEL.minShot && REEL.minShot < REEL.maxShot);
});
test('every cut changes the angle: the next shot is never the one it leaves, and a showpiece gets its own', () => {
  const all = ['wide', ...Object.keys(SHOTS)];
  for (const from of all)
    for (let n = 0; n < 20; n++)
      for (const move of ['crossover', 'fingerSpin', 'stepbackJumper', 'aroundWaist', 'figure8'])
        assert.notEqual(reelShot(n, move, from), from, `${move} ${n} from ${from}`);
  assert.equal(reelShot(1, 'fingerSpin', 'wide'), 'close');
  assert.equal(
    reelShot(4, 'stepbackJumper', 'low'),
    'wide',
    'the jumper plays on the jib, where the hoop is',
  );
  for (const s of [...CYCLE, ...Object.values(FEATURE)]) assert.ok(all.includes(s), s);
  assert.deepEqual(new Set(CYCLE), new Set(all), 'the cycle visits every shot');
});
test('the reel plays a whole show: it starts on the jib, cuts every 1.2 to 7 s once he performs, and uses every shot', () => {
  const base = { x: HERO.x, z: HERO.z, yaw: heroYaw() },
    c = courtContext(base),
    show = new Routine({
      library: MOVES,
      seed: 11,
      ctx: { rim: c.rim, feeder: c.feeder },
      entrance: { from: [0.5, -3.4] },
      dribbleChance: 0.15,
    });
  let reel = null,
    last = 0;
  const cuts = [],
    used = new Set();
  for (let t = 0; t < 240; t += 1 / 30) {
    const move = show.frame(t).move,
      next = reelStep(reel, { clock: t, move });
    if (reel && next.n !== reel.n) {
      assert.notEqual(next.shot, reel.shot);
      if (cuts.length) cuts.push(t - last);
      else cuts.push(0);
      last = t;
    }
    if (move === 'walkUp') assert.equal(next.shot, 'wide', 'the walk-up plays on the jib');
    reel = next;
    used.add(reel.shot);
  }
  const gaps = cuts.slice(1);
  assert.ok(gaps.length > 30, `${gaps.length} cuts in four minutes`);
  assert.ok(Math.min(...gaps) >= REEL.showCut - 1e-6, `shortest shot ${Math.min(...gaps)}`);
  assert.ok(Math.max(...gaps) <= REEL.maxShot + 0.05, `longest shot ${Math.max(...gaps)}`);
  assert.deepEqual(used, new Set(['wide', ...Object.keys(SHOTS)]));
});
test('reelStep keeps its state object until something changes', () => {
  const a = reelStep(null, { clock: 5, move: 'walkUp' });
  assert.deepEqual(a, { shot: 'wide', n: 0, t0: 5, move: 'walkUp' });
  assert.equal(reelStep(a, { clock: 5.1, move: 'walkUp' }), a);
  const b = reelStep(a, { clock: 6, move: 'crossover' });
  assert.equal(b.n, 0, 'too soon to cut');
  assert.equal(b.move, 'crossover');
  const c = reelStep(b, { clock: 9, move: 'spinMove' });
  assert.deepEqual(c, { shot: reelShot(1, 'spinMove', 'wide'), n: 1, t0: 9, move: 'spinMove' });
});
test('the initial arena view gives way to the foreground player after three seconds, preserving his walk-up', () => {
  const start = reelStep(null, { clock: 0, move: 'walkUp' });
  assert.equal(reelStep(start, { clock: 4, move: 'walkUp' }).shot, 'wide');
  const ready = reelStep(start, { clock: 2.4, move: 'dribble' });
  assert.equal(ready.shot, 'wide');
  const foreground = reelStep(ready, { clock: 3, move: 'dribble' });
  assert.notEqual(foreground.shot, 'wide');
  assert.equal(foreground.n, 1);
});
test('every reel shot stays on the floor in front of the benches, off the ground, and clear of everyone standing in the idle gym', () => {
  for (const shot of Object.keys(SHOTS))
    for (const t of shotTimes) {
      const [x, y, z] = reelCamera(shot, t).position;
      assert.ok(z < 8.6 && z > HERO.z + 1.5, `${shot} at ${t}: z ${z}`);
      assert.ok(Math.abs(x) < 13, `${shot} at ${t}: x ${x}`);
      assert.ok(y >= 0.45 && y < 6, `${shot} at ${t}: y ${y}`);
      assert.ok(Math.hypot(x - HERO.x, z - HERO.z) > 3, `${shot} at ${t}: off the hero`);
      for (const p of others)
        assert.ok(
          Math.hypot(x - p.x, z - p.z) > 1.5 || y > 3.2,
          `${shot} at ${t}: ${[x, z]} near a player at ${[p.x, p.z]}`,
        );
    }
});
test('every reel shot holds the hero where the frame asks, on a laptop, a phone upright and a phone on its side', () => {
  for (const aspect of [1440 / 900, 390 / 844, 844 / 390])
    for (const shot of Object.keys(SHOTS))
      for (const t of shotTimes) {
        const s = reelCamera(shot, t, { aspect }),
          [fx, fy] = heroFrame(aspect),
          [x, y] = ndc(s, s.fov, aspect, [HERO.x, SHOTS[shot].aim, HERO.z]),
          [, head] = ndc(s, s.fov, aspect, [HERO.x, 2.0, HERO.z]);
        assert.ok(Math.abs(x - fx) < 0.03, `${shot} at ${aspect.toFixed(2)}: x ${x}`);
        assert.ok(Math.abs(y - fy) < 0.12, `${shot} at ${aspect.toFixed(2)}: y ${y}`);
        assert.ok(head < 0.98, `${shot} at ${aspect.toFixed(2)}: his head is in the frame (${head})`);
      }
});
test('the interface can say where the hero stands in the frame, and the aim follows him as he moves', () => {
  const a = 1440 / 900,
    s = reelCamera('close', 1, { aspect: a, frame: [0.45, 0.1] }),
    [x, y] = ndc(s, s.fov, a, [HERO.x, SHOTS.close.aim, HERO.z]);
  assert.ok(Math.abs(x - 0.45) < 0.03 && Math.abs(y - 0.1) < 0.05, `${x} ${y}`);
  const moved = reelCamera('close', 1, { aspect: a, hero: [HERO.x + 0.5, 0.2, HERO.z - 0.3] });
  assert.deepEqual(
    moved.position,
    reelCamera('close', 1, { aspect: a }).position,
    'the camera itself stays put',
  );
  const [mx] = ndc(moved, moved.fov, a, [HERO.x + 0.5, 0.2 + SHOTS.close.aim, HERO.z - 0.3]);
  assert.ok(Math.abs(mx - heroFrame(a)[0]) < 0.03);
});
test('on a wide screen the reel’s wide shot is the title jib untouched; on a tall one it is re-aimed to hold him in the free band', () => {
  const wide = reelCamera('wide', 0, { aspect: 1.6, clock: 12.5 });
  assert.deepEqual({ position: wide.position, target: wide.target }, titleCamera(12.5));
  assert.equal(wide.fov, titleFov(1.6));
  const a = 390 / 844,
    tall = reelCamera('wide', 0, { aspect: a, clock: 12.5 }),
    [x, y] = ndc(tall, tall.fov, a, [HERO.x, 1.2, HERO.z]);
  assert.deepEqual(tall.position, titleCamera(12.5).position);
  assert.equal(tall.fov, 65);
  assert.ok(Math.abs(x) < 0.03 && Math.abs(y - heroFrame(a)[1]) < 0.03, `${x} ${y}`);
});
test('the dolly is a real push-in: it closes on him fast, then holds', () => {
  const d = t =>
    Math.hypot(reelCamera('dolly', t).position[0] - HERO.x, reelCamera('dolly', t).position[2] - HERO.z);
  assert.ok(d(0) - d(SHOTS.dolly.over) > 1.5, 'it travels');
  assert.ok(d(0) - d(0.4) > (d(0) - d(SHOTS.dolly.over)) * 0.5, 'most of it early');
  assert.ok(Math.abs(d(SHOTS.dolly.over) - d(REEL.maxShot)) < 1e-9, 'then it holds');
});
test('the fly-in leaves the lens of the shot it starts from and lands on the broadcast lens', () => {
  assert.equal(titleFov(1.6, 0, SHOTS.close.fov), SHOTS.close.fov);
  assert.equal(titleFov(1.6, 1, SHOTS.close.fov), 43);
  assert.equal(titleFov(0.46, 0, SHOTS.low.tall), SHOTS.low.tall);
  assert.equal(titleFov(0.46, 1, SHOTS.low.tall), 65);
  const mid = titleFov(1.6, 0.5, 25);
  assert.ok(mid > 25 && mid < 43);
});
test('the reel’s shots stand on the floor, out of any fan’s reach, so the stands need no station there', () => {
  const stands = seatLayout([]).seats.flatMap(s => fanBoxes(s)),
    // the nearest any fan comes to the court: toward a sideline (z) and toward a baseline (x)
    nearZ = Math.min(
      ...stands
        .filter(b => Math.abs(b[5]) > Math.abs(b[3]) || Math.abs(b[3]) < 14)
        .map(b => Math.abs(b[5]) - b[2] / 2),
    ),
    nearX = Math.min(...stands.filter(b => Math.abs(b[3]) > 15).map(b => Math.abs(b[3]) - b[0] / 2));
  assert.ok(
    nearZ - CAMERA_CLEAR > STANDS_Z,
    `a fan reaches z ${nearZ}, its clearance ${CAMERA_CLEAR}: past ${STANDS_Z}`,
  );
  for (const shot of Object.keys(SHOTS))
    for (const t of shotTimes) {
      const from = reelCamera(shot, t);
      // the shot itself, and the fly-in from it until it leaves the floor
      for (let i = 0; i <= 80; i++) {
        const [x, , z] = flyIn(i / 80, from).position;
        if (z > STANDS_Z) break;
        assert.ok(
          Math.abs(x) < nearX - CAMERA_CLEAR,
          `${shot} at ${t}: x ${x} is in reach of a baseline stand`,
        );
      }
      assert.ok(from.position[2] < STANDS_Z, `${shot} at ${t} stands on the floor`);
    }
});
test('past the floor the stands are kept clear along the fly-in from every reel shot', () => {
  const path = titlePath(),
    clear = seatLayout(path).seats.flatMap(s => fanBoxes(s)),
    gap = (b, p) => Math.hypot(...[0, 1, 2].map(a => Math.max(Math.abs(p[a] - b[a + 3]) - b[a] / 2, 0)));
  assert.ok(path.length < 1100, `the stands search few stations (${path.length})`);
  for (const shot of Object.keys(SHOTS))
    for (const t of [0, REEL.maxShot / 2, REEL.maxShot])
      assert.ok(
        path.some(
          q => Math.hypot(...q.map((v, i) => v - flyIn(0.6, reelCamera(shot, t)).position[i])) < 1e-9,
        ),
        `the fly-in from ${shot} at ${t} is on the path`,
      );
  // checked against a denser sampling than titlePath() (a fly-in from every quarter second of every shot, 81 points
  // each): none comes within the clearance of a fan, and each is close to a station
  for (const shot of Object.keys(SHOTS))
    for (let t = 0; t <= REEL.maxShot; t += 0.25) {
      const from = reelCamera(shot, t);
      for (let i = 0; i <= 80; i++) {
        const p = flyIn(i / 80, from).position;
        if (p[2] <= STANDS_Z) continue;
        assert.ok(
          !clear.some(b => gap(b, p) < CAMERA_CLEAR),
          `a fan sits on the fly-in from ${shot} at ${t}`,
        );
      }
    }
  for (const shot of Object.keys(SHOTS))
    for (const t of [0, REEL.maxShot / 2, REEL.maxShot]) {
      const from = reelCamera(shot, t);
      for (let i = 0; i <= 160; i++) {
        const p = flyIn(i / 160, from).position;
        if (p[2] <= STANDS_Z + 0.3) continue;
        const near = Math.min(...path.map(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])));
        assert.ok(near < 0.3, `the fly-in from ${shot} at ${t} is ${near.toFixed(2)} from the path at ${i}`);
      }
    }
});

const finite = shot => [...shot.position, ...shot.target].every(Number.isFinite);
test('a reel shot with no time yet (NaN or undefined seconds in) is the shot at its start, never a NaN camera', () => {
  for (const shot of Object.keys(SHOTS))
    for (const t of [NaN, undefined, 0 - undefined]) {
      const s = reelCamera(shot, t, { aspect: 1440 / 900 });
      assert.ok(finite(s), `${shot} at ${t}: ${JSON.stringify(s)}`);
      assert.deepEqual(s, reelCamera(shot, 0, { aspect: 1440 / 900 }));
    }
});

// The title camera on a stand-in gym: the real camera methods, a camera that records where it was put.
function titleGym({ w = 1440, h = 900, people = [{ position: { x: HERO.x, y: 0, z: HERO.z } }] } = {}) {
  const camera = { at: null, position: { set: (...p) => (camera.at = p) }, lookAt() {} };
  return Object.assign(Object.create(cameraMethods), {
    w,
    h,
    people,
    camera,
    motion: true,
    controls: { enabled: true, target: { set: (...p) => (camera.target = p) } },
  });
}
test('the title’s clock is a number from the moment the title opens, before its first frame is drawn', () => {
  const gym = titleGym();
  gym.setView('title');
  assert.equal(gym.titleClock, 0, 'no frame drawn yet: the clock reads 0, not undefined');
  assert.equal(gym.titleReel.t0, gym.titleClock, 'the reel starts on that clock');
  // a cut stamped on the title's clock at once (as the interface or a test may) still points a real camera
  gym.titleReel = { ...gym.titleReel, shot: 'orbit', n: 1, t0: gym.titleClock };
  gym.aimTitle(1 / 60);
  assert.ok([...gym.camera.at, ...gym.camera.target].every(Number.isFinite), JSON.stringify(gym.camera));
});
test('a non-finite aim or frame never reaches the title camera’s eased state: it keeps the last good one', () => {
  const p = { x: HERO.x, y: 0, z: HERO.z },
    gym = titleGym({ people: [p, p, { position: p }] });
  gym.setView('title');
  gym.aimTitle(1 / 60);
  const hero = gym.reelHero,
    frame = gym.reelFrame,
    at = gym.camera.at;
  p.x = NaN; // a hero with no place this frame
  gym.titleFrame = [NaN, 0];
  gym.aimTitle(1 / 60);
  assert.deepEqual(gym.reelHero, hero, 'the aim holds where he last was');
  assert.deepEqual(gym.reelFrame, frame, 'the frame holds too');
  assert.deepEqual(gym.camera.at, at);
  p.x = HERO.x;
  gym.titleFrame = null;
  gym.aimTitle(1 / 60);
  assert.ok(gym.reelHero.every(Number.isFinite) && gym.reelFrame.every(Number.isFinite));
});
test('a NaN guard says nothing outside a Vite development build (here, as in production)', t => {
  const warn = t.mock.method(console, 'warn', () => {});
  warnNaN('a test value', NaN);
  reelCamera('orbit', NaN);
  assert.equal(warn.mock.callCount(), 0);
});
