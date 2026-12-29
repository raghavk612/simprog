// A ball that has crossed the goal line does not stop: the sum of its bounces (src/sports/physics/bounce.js), a soccer
// goal's nets and frame (src/sports/soccer/goalNet.js), the 3D stage's goal (src/sports/soccer/stage/net.js) and the
// match's pitch seen from above (src/ui/field2d/soccerNet.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateBall, GRASS } from '../src/sports/physics/bounce.js';
import { netBall, shareOf, GOAL, BALL_RADIUS, NETS } from '../src/sports/soccer/goalNet.js';
import { nettedShot, speedAtEnd, dentSheet, dentGoal } from '../src/sports/soccer/stage/net.js';
import { soccerPlay, BEATS } from '../src/sports/soccer/stage/play.js';
import { PITCH } from '../src/sports/soccer/stage/pitch.js';
import { sampleBall, playProblems } from '../src/sports/stage/track.js';
import { soccer, soccerScene, SOCCER_SAMPLE } from '../src/ui/field2d/soccer.js';
import { netFlight, nettedAt, netSeconds } from '../src/ui/field2d/soccerNet.js';
import { makeTimeline, frameAt } from '../src/ui/field2d/timeline.js';

const STEP = 1 / 60;
const moments = (flight, step = STEP) =>
  Array.from({ length: Math.ceil(flight.duration / step) + 2 }, (_, i) => flight.sample(i * step));
const env = { teams: {}, label: k => k, up: x => x, playerOf: () => null };

test('a dropped ball bounces lower each time, then lies still on the grass', () => {
  // Arrange
  const flight = simulateBall({ at: [0, 2, 0], v: [0, 0, 0] });
  // Act
  const heights = moments(flight, 1 / 240).map(s => s.at[1]),
    tops = heights.filter((h, i) => i > 0 && h > heights[i - 1] && h >= (heights[i + 1] ?? h));
  // Assert
  assert.ok(tops.length >= 3, `it bounces more than twice (${tops.length})`);
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] < tops[i - 1], 'each bounce is lower');
  const first = (tops[0] - BALL_RADIUS) / (2 - BALL_RADIUS);
  assert.ok(
    Math.abs(first - GRASS.bounce ** 2) < 0.03,
    `the first comes back to bounce² of the drop (${first})`,
  );
  assert.ok(Math.min(...heights) >= BALL_RADIUS - 1e-9, 'never under the grass');
  const end = flight.sample(flight.duration + 5);
  assert.deepEqual([end.at[1], end.speed, end.air], [BALL_RADIUS, 0, false]);
  assert.ok(flight.duration < 6 && flight.settledAt <= flight.duration);
});

test('a ball rolling on the grass slows to a stop where the friction says', () => {
  const flight = simulateBall({ at: [0, BALL_RADIUS, 0], v: [3, 0, 0] }),
    end = flight.sample(Infinity);
  assert.ok(Math.abs(end.at[0] - 9 / (2 * GRASS.roll)) < 0.05, `v²/2a metres on (${end.at[0]})`);
  assert.ok(Math.abs(flight.settledAt - 3 / GRASS.roll) < 0.05);
  assert.ok(end.turn > 10, 'it has turned as it rolled');
  assert.deepEqual(end.dir.map(Math.sign), [1, 0, 0], 'and keeps the way it went');
});

test('the same start gives the same flight, and a bad start is refused', () => {
  const a = netBall({ at: [0, 1.2, -1], v: [17, -1, 4] }),
    b = netBall({ at: [0, 1.2, -1], v: [17, -1, 4] });
  assert.deepEqual(
    moments(a).map(s => [s.at, s.dents]),
    moments(b).map(s => [s.at, s.dents]),
  );
  assert.throws(() => simulateBall({ at: [0, 1], v: [0, 0, 0] }), TypeError);
  assert.throws(() => simulateBall({ at: [0, 1, 0], v: [0, NaN, 0] }), TypeError);
  assert.throws(() => simulateBall({ at: [0, 1, 0], v: [0, 0, 0], radius: 0 }), TypeError);
});

test('a shot keeps its speed into the net, which gives and lets it drop: it bounces, rolls and lies still in the goal', () => {
  // Arrange: 18 m/s a metre and a half up, a little across goal
  const flight = netBall({ at: [0, 1.5, -1], v: [18, -1, -3] }),
    all = moments(flight, 1 / 240);
  // Act
  const deepest = Math.max(...all.map(s => s.at[0])),
    dent = Math.max(...all.map(s => s.dents.back.depth)),
    hit = all.findIndex(s => s.dents.back.depth > 0),
    afterHit = all.slice(hit),
    out = afterHit.find(s => s.dents.back.depth <= 0 && s.at[0] < GOAL.deep - BALL_RADIUS),
    end = flight.sample(Infinity);
  // Assert
  assert.ok(all[12].at[0] > 0.8, `it is not stopped on the line: ${all[12].at[0]} m in after 0.05 s`);
  assert.ok(
    deepest > GOAL.deep - BALL_RADIUS + 0.15 && deepest < GOAL.deep + 0.6,
    `the net gives (${deepest})`,
  );
  assert.ok(dent > 0.15 && dent < 0.6, `by a believable amount (${dent} m)`);
  assert.ok(out, 'it comes back out of the net');
  assert.ok(out.speed < 18 * 0.35, `much slower than it went in (${out.speed})`);
  const landed = afterHit.findIndex(s => s.at[1] <= BALL_RADIUS + 0.005),
    upAgain = Math.max(...afterHit.slice(landed).map(s => s.at[1]));
  assert.ok(landed > 0, 'it drops to the grass');
  assert.ok(upAgain > BALL_RADIUS + 0.08, `and comes up off it (${upAgain})`);
  assert.ok(end.at[0] > 0 && end.at[0] < GOAL.deep, `it lies inside the goal (${end.at[0]})`);
  assert.ok(Math.abs(end.at[2]) < GOAL.wide / 2);
  assert.deepEqual([end.at[1], end.speed], [BALL_RADIUS, 0]);
  for (const id of NETS) assert.ok(Math.abs(end.dents[id].depth) < 0.05, `${id} hangs still`);
  assert.ok(flight.duration > 0.6 && flight.duration < 4, `in a watchable time (${flight.duration})`);
});

test('every way into the goal ends with the ball at rest and inside the ground', () => {
  for (let i = 0; i < 60; i++) {
    const share = k => shareOf(i, k),
      at = [0, BALL_RADIUS + share(1) * 2.1, (share(2) - 0.5) * 6.6],
      v = [8 + share(3) * 18, share(4) * 6 - 3, (share(5) - 0.5) * 16],
      flight = netBall({ at, v }),
      all = moments(flight);
    for (const s of all) {
      assert.ok(s.at.every(Number.isFinite), `shot ${i}`);
      assert.ok(s.at[1] >= BALL_RADIUS - 1e-9 && s.at[1] < GOAL.high + 0.7, `shot ${i}: height ${s.at[1]}`);
      assert.ok(
        s.at[0] < GOAL.deep + 0.8 && Math.abs(s.at[2]) < GOAL.wide / 2 + 0.8,
        `shot ${i}: through a net`,
      );
    }
    const end = flight.sample(Infinity);
    assert.equal(end.speed, 0, `shot ${i} comes to rest`);
    assert.ok(flight.duration < 6, `shot ${i} in time`);
  }
});

test('a ball that meets a post or the bar comes off it', () => {
  // Arrange: straight at the near post, and up at the bar, both from the pitch
  const post = netBall({ at: [-2, 0.5, -GOAL.wide / 2], v: [15, 0, 0] }),
    bar = netBall({ at: [-2, GOAL.high - 0.3, 0], v: [15, 2.4, 0] });
  // Act
  const offPost = post.sample(0.3),
    offBar = bar.sample(0.3);
  // Assert
  assert.ok(offPost.at[0] < 0 && offPost.dir[0] < 0, 'back off the post, out onto the pitch');
  assert.ok(Math.max(...moments(post).map(s => s.at[0])) < 0.2, 'and never into the goal');
  assert.ok(offBar.dir[0] < 0, 'the bar turns it back');
  assert.ok(Math.max(...moments(bar).map(s => s.at[0])) < 0.2);
});

test('shareOf is a share, the same for the same numbers', () => {
  const shares = Array.from({ length: 200 }, (_, i) => shareOf(i, 3.5));
  assert.ok(shares.every(s => s >= 0 && s < 1));
  assert.ok(new Set(shares.map(s => s.toFixed(3))).size > 150, 'spread out');
  assert.equal(shareOf(4, 2.5), shareOf(4, 2.5));
  assert.ok(Number.isFinite(shareOf(undefined, NaN)));
});

test('the stage’s goal: the volley crosses the line and the ball goes on moving, then rests on the grass in the net', () => {
  // Arrange
  const play = soccerPlay(),
    line = PITCH.long / 2,
    at = t => sampleBall(play.ball, t).at;
  // Assert
  assert.deepEqual(playProblems(play, [line, PITCH.wide / 2]), []);
  assert.ok(Math.abs(at(BEATS.goal - 1e-6)[0] - line) < 0.01, 'the shot ends on the line');
  const before = at(BEATS.goal - 0.05),
    on = at(BEATS.goal),
    after = at(BEATS.goal + 0.05);
  // the ball's speed is the same either side of the line: no stop, no jump
  const speedIn = Math.hypot(...on.map((c, i) => c - before[i])) / 0.05,
    speedOut = Math.hypot(...after.map((c, i) => c - on[i])) / 0.05;
  assert.ok(Math.abs(speedIn - speedOut) / speedIn < 0.12, `${speedIn} m/s in, ${speedOut} m/s after`);
  assert.ok(after[0] > line + 0.5);
  // it is somewhere else every tenth of a second for the first second (the old ball hung at one spot from the goal on)
  for (let i = 1; i <= 10; i++) {
    const a = at(BEATS.goal + (i - 1) / 10),
      b = at(BEATS.goal + i / 10);
    assert.ok(Math.hypot(...a.map((c, k) => c - b[k])) > 0.02, `still moving ${i / 10} s after the goal`);
  }
  assert.ok(play.netAt(BEATS.goal - 0.1) === null);
  const dents = Array.from({ length: 60 }, (_, i) => play.netAt(BEATS.goal + i / 60).back.depth);
  assert.ok(Math.max(...dents) > 0.15, 'the back net is pushed out');
  const rest = sampleBall(play.ball, BEATS.end - 0.01);
  assert.equal(rest.at[1], BALL_RADIUS, 'it lies on the grass, not in the air');
  assert.ok(rest.at[0] > line && rest.at[0] < line + GOAL.deep && Math.abs(rest.at[2]) < GOAL.wide / 2);
  assert.deepEqual(rest.at, at(BEATS.end - 0.5), 'at rest well before the move starts again');
  assert.ok(Math.abs(play.netAt(BEATS.end - 0.01).back.depth) < 0.02);
});

test('speedAtEnd reads a kicked segment’s speed as it lands', () => {
  assert.deepEqual(speedAtEnd({ t0: 1, t1: 3, from: [0, 0, 0], to: [10, 0, 4] }), [5, 0, 2]);
  assert.deepEqual(speedAtEnd({ t0: 0, t1: 2, from: [0, 1, 0], to: [10, 1, 0], apex: 3 }), [5, -6, 0]);
  const net = nettedShot({ t0: 0, t1: 0.5, from: [43, 0.5, 0], to: [52.5, 1, 0], apex: 0 }, 52.5);
  assert.deepEqual(net.ball(0).at, [52.5, 1, 0]);
  assert.ok(net.ball(0.05).at[0] > 53 && net.settledAt > 0.5);
});

// A plane mesh as Three.js has it, as far as dentSheet reads one.
function sheetMesh(which, width, height, nx = 8, ny = 8) {
  const xs = [],
    ys = [],
    zs = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      xs.push((i / nx - 0.5) * width);
      ys.push((0.5 - j / ny) * height);
      zs.push(0);
    }
  const position = {
    count: xs.length,
    needsUpdate: false,
    getX: i => xs[i],
    getY: i => ys[i],
    getZ: i => zs[i],
    setZ: (i, z) => (zs[i] = z),
  };
  return {
    userData: { net: which },
    geometry: { attributes: { position }, parameters: { width, height } },
    zs,
  };
}

test('a dent pushes a sheet out of the goal round the ball, leaves its edges tied, and is taken out again', () => {
  // Arrange: the back net, hit in the middle
  const back = sheetMesh('back', GOAL.wide, GOAL.high),
    centre = (back.zs.length - 1) / 2;
  // Act
  dentSheet(back, { depth: 0.4, at: [GOAL.high / 2, 0] });
  // Assert
  assert.ok(Math.abs(back.zs[centre] + 0.4) < 1e-9, 'the whole dent at the ball, away from the pitch');
  assert.ok(back.zs.every(z => z <= 0 && z >= -0.4));
  assert.deepEqual([back.zs[0], back.zs[8], back.zs.at(-1)], [0, 0, 0], 'the corners stay on the frame');
  assert.ok(Math.abs(back.zs[centre + 2]) < Math.abs(back.zs[centre + 1]), 'less further from the ball');
  assert.equal(back.geometry.attributes.position.needsUpdate, true);
  dentSheet(back, null);
  assert.ok(
    back.zs.every(z => z === 0),
    'flat again',
  );
  // the sides and the roof go their own way out
  const left = sheetMesh('left', GOAL.deep, GOAL.high),
    right = sheetMesh('right', GOAL.deep, GOAL.high),
    roof = sheetMesh('roof', GOAL.deep, GOAL.wide),
    goal = { children: [left, right, roof, back, { userData: {} }] };
  dentGoal(goal, {
    left: { depth: 0.2, at: [1, 1.2] },
    right: { depth: 0.2, at: [1, 1.2] },
    roof: { depth: 0.2, at: [1, 0] },
    back: { depth: 0, at: [0, 0] },
  });
  assert.ok(Math.min(...left.zs) < -0.1 && Math.max(...left.zs) === 0);
  assert.ok(Math.max(...right.zs) > 0.1 && Math.min(...right.zs) === 0);
  assert.ok(Math.max(...roof.zs) > 0.1 && Math.min(...roof.zs) === 0);
  dentGoal(goal, null);
  for (const sheet of [left, right, roof]) assert.ok(sheet.zs.every(z => z === 0));
});

test('on the match’s pitch a goal’s ball goes on into the net and comes to rest there; no other event’s does', () => {
  // Arrange
  const [save, goal, miss] = SOCCER_SAMPLE,
    endT = 2.3;
  // Assert
  assert.equal(netFlight(save), null);
  assert.equal(netFlight(miss), null);
  assert.equal(netSeconds(save), 0);
  assert.equal(nettedAt(goal, endT), null, 'on the line it is still the path’s ball');
  assert.equal(netFlight(goal), netFlight(goal), 'worked out once');
  assert.deepEqual(soccer.plan(save), { duration: 4.8, decidedAt: 4.8 });
  const plan = soccer.plan(goal);
  assert.equal(plan.duration, endT + netSeconds(goal));
  const ballAt = t => soccerScene({ event: goal, pathTime: t, resolved: t >= endT, env }).ball,
    onLine = ballAt(endT),
    places = Array.from({ length: 13 }, (_, i) => ballAt(endT + i * 0.1));
  assert.deepEqual([onLine.x, onLine.y, onLine.h], [100, 52, 0]);
  const just = ballAt(endT + 1e-3);
  assert.ok(
    Math.abs(just.x - 100) < 0.05 && Math.abs(just.y - 52) < 0.05 && just.h < 0.01,
    'no jump at the line',
  );
  assert.ok(places[1].x > 100.8, `past the line a tenth of a second later (${places[1].x})`);
  for (let i = 1; i <= 5; i++)
    assert.ok(
      Math.hypot(
        places[i].x - places[i - 1].x,
        places[i].y - places[i - 1].y,
        places[i].h - places[i - 1].h,
      ) > 0.01,
      `moving ${i / 10} s after the goal`,
    );
  assert.ok(Math.max(...places.map(p => p.h)) > 0.1, 'it leaves the grass');
  assert.ok(Math.max(...places.map(p => p.x)) < 100 + (GOAL.deep + 0.6) / 1.05, 'the net holds it');
  const scenes = Array.from({ length: 40 }, (_, i) =>
    soccerScene({ event: goal, pathTime: endT + i * 0.02, resolved: true, env }),
  );
  assert.ok(Math.max(...scenes.map(s => s.net?.dent ?? 0)) > 0.1, 'the back net gives');
  assert.equal(scenes[5].net.way, 1);
  const rest = ballAt(plan.duration);
  assert.deepEqual(rest, ballAt(Infinity), 'at the end of the play it lies still');
  assert.ok(rest.x > 100 && rest.x < 100 + GOAL.deep / 1.05 && rest.h === 0 && rest.air === false);
  assert.equal(soccer.snapshot({ event: goal, pathTime: plan.duration, resolved: true, env }).ball.x, rest.x);
  // a later event with no place on the pitch (a whistle) leaves the ball where it lies
  const whistle = { n: 9, kind: 'period', period: 'half', side: null, players: [] },
    later = soccerScene({
      event: whistle,
      pathTime: 0,
      resolved: true,
      env,
      model: soccer.model([goal, whistle]),
    });
  assert.deepEqual(later.ball, rest);
});

test('a goal at the other end goes into that net, and the view’s clock gives it the time, reduced motion its end', () => {
  // Arrange: the sample's goal, turned round
  const [, goal] = SOCCER_SAMPLE,
    away = { ...goal, side: 'away', path: goal.path.map(p => ({ ...p, x: 100 - p.x })) },
    plan = soccer.plan(away),
    tl = makeTimeline(plan),
    reduced = makeTimeline({ ...plan, reduced: true });
  // Act
  const mid = soccerScene({ event: away, pathTime: 2.5, resolved: true, env }),
    held = frameAt(reduced, 0);
  // Assert
  assert.ok(mid.ball.x < 0 && mid.ball.x > -2.6 && mid.net.way === -1 && mid.net.line === 0);
  assert.ok(
    tl.total > plan.duration && tl.resolveAt < tl.lead + 2.3 + 1e-9,
    'decided on the line, as before',
  );
  assert.equal(held.pathTime, plan.duration, 'nothing travels: the ball is in the net from the first frame');
  assert.equal(soccerScene({ event: away, pathTime: held.pathTime, resolved: true, env }).ball.h, 0);
  // a penalty scored is a goal too; one saved is not
  const pk = { n: 3, kind: 'pk', side: 'home', players: [1, 2], chance: { made: true } },
    scored = {
      ...pk,
      path: [
        { x: 89, y: 50, t: 0, a: 'shot' },
        { x: 100, y: 51, t: 0.6, a: 'goal' },
      ],
    },
    saved = {
      ...pk,
      path: [
        { x: 89, y: 50, t: 0, a: 'shot' },
        { x: 99, y: 51, t: 0.6, a: 'save' },
      ],
    };
  assert.ok(netSeconds(scored) > 0.4);
  assert.equal(netSeconds(saved), 0);
  assert.equal(netSeconds(null), 0);
  assert.equal(netSeconds({ kind: 'card' }), 0);
});
